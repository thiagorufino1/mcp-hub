/**
 * Everything the app is configured with, kept in the memory of the backend: models and their keys,
 * MCP servers and their secrets, and what each tool may do. Nothing is written to disk, so a
 * restart forgets it all. The browser only ever gets the redacted views and sends back ids.
 */
import { createHash } from "node:crypto";

import type { LLMConfig } from "@/types/llm-config";
import type { McpServerConfig } from "@/types/mcp";

import { modelName, uniqueName } from "./model-configs.ts";
import { connectionIdentity, mergeModelConfig, mergeServerSecrets, redactModelConfig, redactServer, serverIdentity } from "./secrets.ts";
import {
  isToolEnabled,
  policyKey,
  resolvePolicy,
  toolFingerprint,
  withEnabled,
  type ToolPolicies,
  type ToolPolicy,
} from "./tool-policy.ts";

export type ModelEntry = { id: string; name: string; config: LLMConfig };

type Store = {
  models: Map<string, ModelEntry>;
  servers: Map<string, McpServerConfig>;
  policies: ToolPolicies;
  usedApprovals: Set<string>;
  /** What each approval was asked for: the server's connection and the tool, as they were then. */
  askedApprovals: Map<string, string>;
};

const empty = (): Store => ({ models: new Map(), servers: new Map(), policies: {}, usedApprovals: new Set(), askedApprovals: new Map() });
// On globalThis so every route sees the same memory, also across reloads in development.
const holder = globalThis as typeof globalThis & { playground?: Store };
const store = () => (holder.playground ??= empty());

export function resetStore() {
  holder.playground = empty();
}

export function listModels(): ModelEntry[] {
  return [...store().models.values()].map((entry) => ({ ...entry, config: redactModelConfig(entry.config) }));
}

export function getModel(id: string) {
  return store().models.get(id);
}

/** A configuration from a form, with the stored key put back when it was left untouched. */
export function resolveModelConfig(config: LLMConfig, id?: string) {
  return mergeModelConfig(config, id ? getModel(id)?.config : undefined);
}

export function saveModel({ id = crypto.randomUUID(), name, config }: { id?: string; name: string; config: LLMConfig }) {
  const resolved = resolveModelConfig(config, id);
  const others = [...store().models.values()].filter((entry) => entry.id !== id);
  store().models.set(id, { id, name: uniqueName(name.trim() || modelName(resolved), others), config: resolved });
  return id;
}

/** With their keys, for the backup. Never sent to the browser as they are. */
export function allModels(): ModelEntry[] {
  return [...store().models.values()];
}

export function putModel(entry: ModelEntry) {
  store().models.set(entry.id, entry);
}

export function removeModel(id: string) {
  store().models.delete(id);
}

export function listServers() {
  return [...store().servers.values()].map(redactServer);
}

export function allServers() {
  return [...store().servers.values()];
}

export function getServer(id: string) {
  return store().servers.get(id);
}

export function mergeServer(next: McpServerConfig) {
  return mergeServerSecrets(next, getServer(next.id));
}

export function putServer(server: McpServerConfig) {
  const previous = getServer(server.id);
  // "Always allow" was given to what the server was then, not to whatever it points at now.
  if (previous && serverIdentity(previous) !== serverIdentity(server)) {
    for (const [key, saved] of Object.entries(store().policies)) {
      if (key.startsWith(`${server.id}/`) && saved.policy === "allow") store().policies[key] = { ...saved, policy: "ask" };
    }
  }
  store().servers.set(server.id, server);
}

export function removeServer(id: string) {
  store().servers.delete(id);
  for (const key of Object.keys(store().policies)) if (key.startsWith(`${id}/`)) delete store().policies[key];
}

export function replacePolicies(serverId: string, policies: ToolPolicies) {
  for (const key of Object.keys(store().policies)) if (key.startsWith(`${serverId}/`)) delete store().policies[key];
  Object.assign(store().policies, policies);
}

export function listPolicies(): ToolPolicies {
  return store().policies;
}

export function setToolPolicy(serverId: string, toolName: string, change: { policy?: ToolPolicy; enabled?: boolean; fingerprint?: string }) {
  const tool = getServer(serverId)?.tools.find((item) => item.name === toolName);
  if (!tool) return;
  // "Always allow" is given to the definition on the screen, not to whatever the server says by now.
  if (change.policy === "allow" && change.fingerprint !== undefined && change.fingerprint !== toolFingerprint(tool)) {
    throw new Error("The tool changed since it was shown. Check it again.");
  }
  const key = policyKey(serverId, toolName);
  let saved = store().policies[key];
  if (change.policy) saved = { ...saved, policy: change.policy, fingerprint: toolFingerprint(tool) };
  if (change.enabled !== undefined) saved = withEnabled(saved, tool, change.enabled);
  store().policies[key] = saved;
}

/** The single answer to "may this tool run", used by the chat and by the inspector. */
export function toolDecision(serverId: string, toolName: string): "allow" | "ask" | "disabled" {
  const server = getServer(serverId);
  const tool = server?.tools.find((item) => item.name === toolName);
  const saved = store().policies[policyKey(serverId, toolName)];
  if (!server?.enabled || !tool || !isToolEnabled(saved)) return "disabled";
  return resolvePolicy(saved, tool) === "allow" ? "allow" : "ask";
}

/** What a call was approved or allowed for: where it goes, as whom, and what the tool says it does. */
export function toolBinding(server: McpServerConfig, tool: { name: string; description?: string; inputSchema?: unknown }) {
  return createHash("sha256").update(JSON.stringify([connectionIdentity(server), toolFingerprint(tool)])).digest("hex");
}

/**
 * Asked again right before each call, because a reply runs for a while: the stored server to call,
 * or nothing when it was changed, turned off, removed, or no longer allowed to run unasked.
 */
export function stillRunnable(serverId: string, toolName: string, binding: string, unasked: boolean) {
  const decision = toolDecision(serverId, toolName);
  if (decision === "disabled" || (unasked && decision !== "allow")) return undefined;
  const server = getServer(serverId)!;
  return toolBinding(server, server.tools.find((item) => item.name === toolName)!) === binding ? server : undefined;
}

export function usedApprovals() {
  return store().usedApprovals;
}

export function askedApprovals() {
  return store().askedApprovals;
}
