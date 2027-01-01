/**
 * The configurations as a file the user keeps. Keys, headers and tokens only go in it encrypted with
 * a password, and reading it back either applies everything chosen or nothing.
 */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { z } from "zod";

import type { LLMConfig } from "@/types/llm-config";
import type { McpServerConfig } from "@/types/mcp";

import { McpServerSchema } from "./mcp-server-schema.ts";
import { uniqueName } from "./model-configs.ts";
import { connectionIdentity, MASK, mergeModelConfig, mergeServerSecrets, redactModelConfig, redactServer, serverIdentity } from "./secrets.ts";
import { allServers, allModels, listPolicies, putModel, putServer, replacePolicies } from "./store.ts";
import { isToolEnabled, type ToolPolicies } from "./tool-policy.ts";

const VERSION = 1;
const Id = z.string().regex(/^[\w-]{1,80}$/);
const text = z.string().max(4000);

const Model = z.object({
  id: Id,
  name: z.string().min(1).max(120),
  config: z
    .object({ provider: z.enum(["openai", "azure", "bedrock", "google", "ollama", "anthropic", "groq", "xai", "mistral", "deepseek"]) })
    .catchall(text),
});
const Prompt = z.object({ id: z.string().max(80), content: z.string().max(100_000) }).passthrough();
const File = z.object({
  app: z.literal("mcp-playground"),
  version: z.literal(VERSION),
  createdAt: z.string().max(40).optional(),
  models: z.array(Model).max(100),
  servers: z.array(McpServerSchema).max(100),
  policies: z.record(
    z.string().max(300),
    z.object({ policy: z.enum(["ask", "allow", "block"]).optional(), enabled: z.boolean().optional(), fingerprint: z.string().max(1_000_000).optional() }).passthrough(),
  ),
  prompts: z.array(Prompt).max(100).optional().default([]),
  activePromptId: z.string().max(80).nullable().optional(),
  preferences: z.object({ locale: z.enum(["en", "pt-BR"]).optional(), theme: z.enum(["light", "dark", "system"]).optional() }).optional().default({}),
  secrets: z.object({ salt: z.string(), iv: z.string(), tag: z.string(), data: z.string() }).optional(),
});
const Secrets = z.object({
  models: z.record(z.string(), z.record(z.string(), z.string())),
  servers: z.record(
    z.string(),
    z.object({
      url: z.string().optional(),
      command: z.string().optional(),
      args: z.array(z.string()).optional(),
      env: z.record(z.string(), z.string()).optional(),
      headers: z.record(z.string(), z.string()).optional(),
      oauth: z.record(z.string(), z.string()).optional(),
    }),
  ),
});

export type BackupExtras = {
  prompts?: { id: string; content: string }[];
  activePromptId?: string | null;
  preferences?: { locale?: "en" | "pt-BR"; theme?: "light" | "dark" | "system" };
};

const key = (password: string, salt: Buffer) => scryptSync(password, salt, 32, { N: 2 ** 15, maxmem: 64 * 1024 * 1024 });

function seal(value: unknown, password: string) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(password, salt), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  const [s, i, t, d] = [salt, iv, cipher.getAuthTag(), data].map((part) => part.toString("base64"));
  return { salt: s, iv: i, tag: t, data: d };
}

function open(sealed: { salt: string; iv: string; tag: string; data: string }, password: string) {
  const [salt, iv, tag, data] = [sealed.salt, sealed.iv, sealed.tag, sealed.data].map((part) => Buffer.from(part, "base64"));
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(password, salt), iv, { authTagLength: 16 });
    decipher.setAuthTag(tag);
    return Secrets.parse(JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8")));
  } catch {
    throw new Error("backup.wrongPassword");
  }
}

const SECRET_FIELDS = ["apiKey", "secretKey", "accessKeyId", "sessionToken"] as const;
/** Sealed with the keys, so that an edited file cannot send a key somewhere else. */
const DESTINATION_FIELDS = ["provider", "endpoint", "baseUrl", "region"] as const;

/** Only how a server is reached; what it offered and its state are found again on connecting. */
function settings(server: McpServerConfig) {
  const { id, name, enabled, description, authMode, transport, command, args, url, env, headers, oauth } = server;
  return {
    id, name, enabled, description, authMode, transport, command, args, url, env, headers,
    oauth: oauth && { clientId: oauth.clientId, clientName: oauth.clientName, scope: oauth.scope },
  };
}

export function createBackup(extras: BackupExtras, password?: string) {
  const models = allModels();
  const servers = allServers();
  const secrets = password && {
    models: Object.fromEntries(
      models.map((entry) => {
        const config = entry.config as unknown as Record<string, string>;
        return [entry.id, Object.fromEntries([...SECRET_FIELDS, ...DESTINATION_FIELDS].flatMap((field) => (config[field] ? [[field, config[field]]] : [])))];
      }),
    ),
    servers: Object.fromEntries(
      servers.map(({ id, url, command, args, env, headers, oauth }) => [
        id,
        { url, command, args, env, headers, oauth: oauth && Object.fromEntries(Object.entries(oauth).filter(([, value]) => typeof value === "string" && value)) },
      ]),
    ),
  };

  return JSON.stringify(
    {
      app: "mcp-playground",
      version: VERSION,
      createdAt: new Date().toISOString(),
      models: models.map((entry) => {
        const config = redactModelConfig(entry.config) as unknown as Record<string, string>;
        for (const field of SECRET_FIELDS) if (field in config) config[field] = "";
        return { ...entry, config };
      }),
      servers: servers.map((server) => settings(redactServer(server))),
      policies: listPolicies(),
      prompts: extras.prompts ?? [],
      activePromptId: extras.activePromptId ?? null,
      preferences: extras.preferences ?? {},
      secrets: secrets ? seal(secrets, password) : undefined,
    },
    null,
    2,
  );
}

function read(content: string) {
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    throw new Error("backup.invalid");
  }
  const { app, version } = (value ?? {}) as { app?: unknown; version?: unknown };
  if (app === "mcp-playground" && typeof version === "number" && version > VERSION) throw new Error("backup.newer");
  const parsed = File.safeParse(value);
  if (!parsed.success) throw new Error("backup.invalid");
  return parsed.data;
}

/** What the preview showed has to be what is restored: the sealed values may not point anywhere else. */
function assertAsShown(file: z.infer<typeof File>, secrets: z.infer<typeof Secrets>) {
  for (const entry of file.models) {
    const sealed = secrets.models[entry.id];
    const shown = entry.config as Record<string, string>;
    if (sealed && DESTINATION_FIELDS.some((field) => (sealed[field] ?? "") !== (shown[field] ?? ""))) throw new Error("backup.invalid");
  }
  const names = (values?: Record<string, string>) => Object.keys(values ?? {}).sort().join();
  for (const entry of file.servers) {
    const own = secrets.servers[entry.id];
    if (!own) continue;
    const real = redactServer({ ...entry, ...own, tools: [] } as unknown as McpServerConfig);
    const target = (server: { url?: string; command?: string; args?: string[] }) => JSON.stringify([server.url ?? "", server.command ?? "", server.args ?? []]);
    // Only the sealed side is masked: the entry the preview reads has to be that masked form already.
    const written = entry as unknown as McpServerConfig;
    // Shown means the names and also the values that are not hidden.
    const values = (given?: Record<string, string>) => JSON.stringify(Object.entries(given ?? {}).sort(([a], [b]) => a.localeCompare(b)));
    const plain = (server: McpServerConfig) => values(server.env) + values(server.headers);
    if (target(real) !== target(written) || names(real.env) !== names(entry.env) || plain(real) !== plain(written)) {
      throw new Error("backup.invalid");
    }
  }
}

/** Where a model sends the conversation, when that is not the provider's own address. */
const addressOf = (config: object) => {
  const { provider, endpoint, baseUrl } = config as Record<string, string | undefined>;
  return endpoint || baseUrl ? `${provider} ${endpoint ?? ""} ${baseUrl ?? ""}` : "";
};
const newAddress = (config: object) => {
  const address = addressOf(config);
  return Boolean(address) && !allModels().some((model) => addressOf(model.config) === address);
};

/** The entry already here that an entry of the file stands for: same id, or else same name. */
function match<T extends { id: string; name: string }>(entry: { id: string; name: string }, existing: T[]) {
  return existing.find((item) => item.id === entry.id) ?? existing.find((item) => item.name.toLowerCase() === entry.name.toLowerCase());
}

export function previewBackup(content: string) {
  const file = read(content);
  const models = allModels();
  const servers = allServers();
  return {
    encrypted: Boolean(file.secrets),
    createdAt: file.createdAt,
    models: file.models.map((entry) => ({
      key: `model:${entry.id}`,
      name: entry.name,
      detail: [entry.config.provider, entry.config.endpoint, entry.config.baseUrl, entry.config.region].filter(Boolean).join("  "),
      newAddress: newAddress(entry.config),
      conflict: match(entry, models)?.name ?? null,
    })),
    servers: file.servers.map((entry) => ({
      key: `server:${entry.id}`,
      name: entry.name,
      // The command or address is shown so nothing runs that the person has not seen, and so are the variables.
      detail: [
        entry.transport === "stdio" ? [entry.command, ...entry.args].join(" ") : (entry.url ?? ""),
        // A variable and a header may share a name, so they are listed apart.
        ...([["env", entry.env], ["header", entry.headers]] as const).flatMap(([kind, values]) =>
          Object.entries(values ?? {}).map(([name, value]) => `${kind} ${name}${value && value !== MASK ? `=${value}` : ""}`),
        ),
      ].join("  "),
      conflict: match(entry, servers)?.name ?? null,
    })),
    policies: Object.keys(file.policies).length,
    // Every tool that would run without asking, by name.
    allowList: Object.entries(file.policies)
      .filter(([, saved]) => saved.policy === "allow")
      .map(([name]) => {
        const [id, ...tool] = name.split("/");
        return `${file.servers.find((entry) => entry.id === id)?.name ?? id} / ${tool.join("/")}`;
      }),
    signIns: Boolean(file.secrets) && file.servers.some((entry) => entry.authMode === "oauth"),
    prompts: file.prompts.length,
    // Instructions to the model: shown before they are taken.
    promptTexts: file.prompts.map((prompt) => prompt.content),
  };
}

export type BackupPreview = ReturnType<typeof previewBackup>;

type RestoreOptions = {
  password?: string;
  /** Keys from the preview of the existing entries to overwrite. The others stay as they are. */
  replace?: string[];
  restoreAllow?: boolean;
  restoreSignIns?: boolean;
  /** The person saw the model addresses this app has not used before. */
  trustAddresses?: boolean;
};

export function restoreBackup(content: string, { password, replace = [], restoreAllow = false, restoreSignIns = false, trustAddresses = false }: RestoreOptions) {
  const file = read(content);
  if (file.secrets && !password) throw new Error("backup.passwordNeeded");
  const secrets = file.secrets && open(file.secrets, password!);
  if (secrets) assertAsShown(file, secrets);
  const needsSecrets: string[] = [];

  // Everything is worked out before anything is stored.
  const existingModels = allModels();
  const takenNames = [...existingModels];
  const models = file.models.flatMap((entry) => {
    const current = match(entry, existingModels);
    if (current && !replace.includes(`model:${entry.id}`)) return [];
    const id = current?.id ?? entry.id;
    const sealed = secrets?.models[entry.id] ?? {};
    const given = { ...entry.config } as Record<string, string>;
    if (!trustAddresses && newAddress(entry.config)) throw new Error("backup.confirmAddress");
    for (const field of SECRET_FIELDS) if (sealed[field]) given[field] = sealed[field];
    for (const field of SECRET_FIELDS) {
      if (!(field in given) || given[field]) continue;
      try {
        const kept = mergeModelConfig({ ...given, [field]: MASK } as unknown as LLMConfig, current?.config);
        given[field] = (kept as unknown as Record<string, string>)[field];
      } catch {
        if (!needsSecrets.includes(entry.name)) needsSecrets.push(entry.name);
      }
    }
    const name = uniqueName(entry.name, takenNames.filter((other) => other.id !== id));
    takenNames.push({ id, name, config: given as unknown as LLMConfig });
    return [{ id, name, config: given as unknown as LLMConfig }];
  });

  const existingServers = allServers();
  const servers: McpServerConfig[] = [];
  const policies: Record<string, ToolPolicies> = {};
  for (const entry of file.servers) {
    const current = match(entry, existingServers);
    if (current && !replace.includes(`server:${entry.id}`)) continue;
    const id = current?.id ?? entry.id;
    const own = secrets?.servers[entry.id];
    let next = { ...entry, ...own, id, tools: [], connectionStatus: "pending" } as McpServerConfig;
    if (!own) {
      try {
        next = mergeServerSecrets(next, current);
      } catch {
        const blank = (values: Record<string, string>) =>
          Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value === MASK ? "" : value]));
        next = { ...next, env: blank(next.env), headers: blank(next.headers ?? {}) };
        needsSecrets.push(entry.name);
      }
    }
    const same = current !== undefined && serverIdentity(current) === serverIdentity(next);
    // Tokens in a file may belong to whoever wrote it. The ones already here stay unless asked.
    if (next.authMode === "oauth" && own && !restoreSignIns) {
      const { clientId, clientName, clientSecret, scope } = next.oauth ?? {};
      next.oauth = same && current.oauth?.accessToken ? current.oauth : { clientId, clientName, clientSecret, scope };
    } else if (next.oauth?.accessToken && next.oauth.accessToken !== current?.oauth?.accessToken) {
      next.oauth = { ...next.oauth, grantedAt: Date.now() };
    }
    // A server from a file starts off: nothing runs or connects until the person turns it on.
    const unchanged = same && connectionIdentity(current) === connectionIdentity(next);
    servers.push({ ...next, enabled: unchanged && current.enabled, tools: same ? current.tools : [] });
    policies[id] = Object.fromEntries(
      Object.entries(file.policies)
        .filter(([name]) => name.startsWith(`${entry.id}/`))
        .map(([name, saved]) => [
          `${id}/${name.slice(entry.id.length + 1)}`,
          saved.policy === "allow" && !restoreAllow ? { ...saved, policy: "ask" as const } : saved,
        ]),
    ) as ToolPolicies;
    // A tool turned off here stays off, whether the file has it on or leaves it out.
    for (const [name, saved] of Object.entries(listPolicies())) {
      if (!current || !name.startsWith(`${current.id}/`) || isToolEnabled(saved)) continue;
      const moved = `${id}/${name.slice(current.id.length + 1)}`;
      policies[id][moved] = { ...(policies[id][moved] ?? saved), disabled: true };
    }
  }

  models.forEach(putModel);
  servers.forEach((server) => {
    putServer(server);
    replacePolicies(server.id, policies[server.id]);
  });

  return {
    models: models.map((entry) => entry.name),
    servers: servers.map((entry) => entry.name),
    serverIds: servers.map((entry) => entry.id),
    needsSecrets,
    prompts: file.prompts,
    activePromptId: file.activePromptId ?? null,
    preferences: file.preferences,
  };
}
