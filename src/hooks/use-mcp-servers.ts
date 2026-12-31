"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { apiFetch } from "@/lib/api-client";
import { migrateLocalJsonToSession, SESSION_MCP_SERVER_KEY, writeSessionJson } from "@/lib/client-storage";
import {
  clearPendingMcpOAuth,
  readPendingMcpOAuth,
  savePendingMcpOAuth,
  waitForMcpOAuthCallback,
} from "@/lib/mcp-oauth-browser";
import type { PendingMcpOAuth } from "@/lib/mcp-oauth-browser";
import type { McpInspectResponse, McpServerConfig } from "@/types/mcp";

const LEGACY_MCP_STORAGE_KEY = "ai-chat-mcp-servers";
const MCP_REVALIDATION_INTERVAL_MS = 20000;
const MCP_REVALIDATION_FOCUS_DEBOUNCE_MS = 1500;
const MCP_REVALIDATION_ERROR_BACKOFF_MS = 45000;

function isDeprecatedLocalTestServer(server: Partial<McpServerConfig>) {
  const normalizedUrl = server.url?.trim().toLowerCase();
  const normalizedName = server.name?.trim().toLowerCase();

  return (
    normalizedUrl === "http://localhost:3001/mcp" ||
    normalizedUrl === "http://localhost:3002/mcp" ||
    normalizedName === "server 3001" ||
    normalizedName === "server 3002"
  );
}

function normalizeStoredServer(server: Partial<McpServerConfig>): McpServerConfig | null {
  if (!server.id || !server.name || !server.transport) {
    return null;
  }

  return {
    authMode: server.authMode ?? "none",
    approvalMode: server.approvalMode ?? "never",
    approvedToolNames: Array.isArray(server.approvedToolNames) ? server.approvedToolNames : [],
    args: Array.isArray(server.args) ? server.args : [],
    command: server.command,
    connectionStatus: server.connectionStatus ?? "pending",
    enabled: server.enabled ?? true,
    description: server.description,
    env: server.env ?? {},
    errorMessage: server.errorMessage,
    headers: server.headers ?? {},
    id: server.id,
    lastCheckedAt: server.lastCheckedAt,
    name: server.name,
    oauth: server.oauth,
    tools: Array.isArray(server.tools) ? server.tools : [],
    prompts: Array.isArray(server.prompts) ? server.prompts : [],
    resources: Array.isArray(server.resources) ? server.resources : [],
    transport: server.transport,
    url: server.url,
  };
}

/** MCP servers kept for the browser session: status checks, OAuth sign-in and persistence. */
export function useMcpServers() {
  const { t } = useAppPreferences();
  const [mcpServers, setMcpServers] = useState<McpServerConfig[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  const [retestingServerIds, setRetestingServerIds] = useState<string[]>([]);
  const [togglingServerIds, setTogglingServerIds] = useState<string[]>([]);
  const hasRevalidatedStoredServersRef = useRef(false);
  const isRevalidatingServersRef = useRef(false);
  const nextAllowedRevalidationAtRef = useRef<Record<string, number>>({});
  const focusRevalidationTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      const parsed = migrateLocalJsonToSession<Array<Partial<McpServerConfig>>>(
        LEGACY_MCP_STORAGE_KEY,
        SESSION_MCP_SERVER_KEY,
      );
      if (Array.isArray(parsed)) {
        setMcpServers(
          parsed
            .filter((server) => !isDeprecatedLocalTestServer(server))
            .map(normalizeStoredServer)
            .filter(Boolean) as McpServerConfig[],
        );
      }
    } catch {
      // Ignore corrupted server config.
    }

    setIsHydrated(true);
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    try {
      writeSessionJson(SESSION_MCP_SERVER_KEY, mcpServers);
    } catch {
      // Quota exceeded — skip persistence silently.
    }
  }, [isHydrated, mcpServers]);

  const inspectServer = useCallback(async (server: McpServerConfig) => {
    const response = await apiFetch("/api/mcp/inspect", {
      body: JSON.stringify({ server }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });

    const payload = (await response.json()) as McpInspectResponse | { error?: string };

    if (!("server" in payload)) {
      const errorMessage = "error" in payload ? payload.error : undefined;
      throw new Error(errorMessage ?? t("chat.mcpValidateFailed"));
    }

    return {
      ok: response.ok && payload.server.connectionStatus === "connected",
      server: payload.server,
    };
  }, [t]);

  const revalidateServers = useCallback(async (
    servers: McpServerConfig[],
    options?: { silent?: boolean },
  ) => {
    const enabledServers = servers.filter((server) => server.enabled);

    if (enabledServers.length === 0 || isRevalidatingServersRef.current) {
      return servers;
    }

    isRevalidatingServersRef.current = true;
    const serverIds = enabledServers.map((server) => server.id);
    if (!options?.silent) {
      setRetestingServerIds((current) => [...new Set([...current, ...serverIds])]);
    }

    try {
      const results = await Promise.all(
        enabledServers.map(async (server) => {
          try {
            return await inspectServer(server);
          } catch {
            return { ok: false, server: { ...server, connectionStatus: "error" as const, tools: [] } };
          }
        }),
      );

      const inspectedServers = results.map((result) => result.server);
      const byId = new Map(inspectedServers.map((server) => [server.id, server]));

      setMcpServers((current) =>
        current.map((server) => byId.get(server.id) ?? server),
      );

      const nextAllowed = { ...nextAllowedRevalidationAtRef.current };
      const now = Date.now();
      for (const server of inspectedServers) {
        nextAllowed[server.id] =
          server.connectionStatus === "connected"
            ? 0
            : now + MCP_REVALIDATION_ERROR_BACKOFF_MS;
      }
      nextAllowedRevalidationAtRef.current = nextAllowed;

      return inspectedServers;
    } finally {
      isRevalidatingServersRef.current = false;
      if (!options?.silent) {
        setRetestingServerIds((current) => current.filter((id) => !serverIds.includes(id)));
      }
    }
  }, [inspectServer]);

  async function handleToggleServerEnabled(serverId: string) {
    if (togglingServerIds.includes(serverId) || retestingServerIds.includes(serverId)) {
      return;
    }

    const target = mcpServers.find((server) => server.id === serverId);
    if (!target) {
      return;
    }

    setTogglingServerIds((current) => [...new Set([...current, serverId])]);

    if (target.enabled) {
      setMcpServers((current) =>
        current.map((server) =>
          server.id === serverId
            ? {
              ...server,
              enabled: false,
            }
            : server,
        ),
      );
      setRetestingServerIds((current) => current.filter((id) => id !== serverId));
      nextAllowedRevalidationAtRef.current = {
        ...nextAllowedRevalidationAtRef.current,
        [serverId]: 0,
      };
      setTogglingServerIds((current) => current.filter((id) => id !== serverId));
      return;
    }

    const enabledServer = {
      ...target,
      connectionStatus: "pending" as const,
      enabled: true,
      errorMessage: undefined,
      tools: [],
    };

    setMcpServers((current) =>
      current.map((server) => (server.id === serverId ? enabledServer : server)),
    );
    setRetestingServerIds((current) => [...new Set([...current, serverId])]);

    try {
      const result = await inspectServer(enabledServer);
      setMcpServers((current) =>
        current.map((server) => (server.id === serverId ? result.server : server)),
      );
      nextAllowedRevalidationAtRef.current = {
        ...nextAllowedRevalidationAtRef.current,
        [serverId]:
          result.server.connectionStatus === "connected"
            ? 0
            : Date.now() + MCP_REVALIDATION_ERROR_BACKOFF_MS,
      };
    } catch {
      setMcpServers((current) =>
        current.map((server) =>
          server.id === serverId
            ? {
              ...enabledServer,
              connectionStatus: "error",
              errorMessage: t("chat.mcpValidateFailed"),
            }
            : server,
        ),
      );
      nextAllowedRevalidationAtRef.current = {
        ...nextAllowedRevalidationAtRef.current,
        [serverId]: Date.now() + MCP_REVALIDATION_ERROR_BACKOFF_MS,
      };
    } finally {
      setRetestingServerIds((current) => current.filter((id) => id !== serverId));
      setTogglingServerIds((current) => current.filter((id) => id !== serverId));
    }
  }

  function handleImportServers(servers: McpServerConfig[]) {
    setMcpServers((current) => [...current, ...servers]);
  }

  async function handleSaveServer(server: McpServerConfig) {
    const preparedServer =
      server.authMode === "oauth" && !server.oauth?.accessToken
        ? await completeMcpOAuth(server)
        : server;

    const result = await inspectServer(preparedServer);
    if (!result.ok) {
      throw new Error(result.server.errorMessage ?? t("chat.mcpConnectFailed"));
    }
    const inspectedServer = result.server;

    setMcpServers((current) => {
      const existingIndex = current.findIndex((item) => item.id === inspectedServer.id);
      if (existingIndex === -1) {
        return [...current, inspectedServer];
      }

      return current.map((item) => (item.id === inspectedServer.id ? inspectedServer : item));
    });

  }

  async function completeMcpOAuth(server: McpServerConfig) {
    if (server.transport === "stdio") {
      return server;
    }

    const redirectUri = new URL("/oauth/callback", window.location.origin).toString();
    const response = await apiFetch("/api/mcp/oauth/start", {
      body: JSON.stringify({
        clientName: server.oauth?.clientName?.trim() || "MCP Hub",
        clientId: server.oauth?.clientId?.trim() || undefined,
        clientUri: window.location.origin,
        redirectUri,
        resourceUrl: server.url ?? "",
        scope: server.oauth?.scope?.trim() || undefined,
      }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });

    const payload = (await response.json()) as
      | {
          authorizationServerUrl: string;
          authorizationUrl: string;
          clientId: string;
          clientSecret?: string;
          codeVerifier: string;
          redirectUri: string;
          resourceUrl: string;
          scope?: string;
          state: string;
          tokenEndpoint: string;
        }
      | { error?: string };

    if (!response.ok || !("authorizationUrl" in payload)) {
      throw new Error("error" in payload ? payload.error ?? t("chat.mcpConnectFailed") : t("chat.mcpConnectFailed"));
    }

    const pending: PendingMcpOAuth = {
      authorizationServerUrl: payload.authorizationServerUrl,
      clientId: payload.clientId,
      clientName: server.oauth?.clientName?.trim() || "MCP Hub",
      clientSecret: payload.clientSecret,
      codeVerifier: payload.codeVerifier,
      redirectUri: payload.redirectUri,
      resourceUrl: payload.resourceUrl,
      scope: payload.scope,
      state: payload.state,
      tokenEndpoint: payload.tokenEndpoint,
    };

    savePendingMcpOAuth(pending);

    try {
      const callback = await waitForMcpOAuthCallback(payload.state, payload.authorizationUrl);

      if (callback.error) {
        throw new Error(callback.errorDescription || callback.error);
      }

      if (!callback.code) {
        throw new Error("OAuth callback missing authorization code.");
      }

      const stored = readPendingMcpOAuth(payload.state);
      if (!stored) {
        throw new Error("OAuth session expired.");
      }

      const exchangeResponse = await apiFetch("/api/mcp/oauth/exchange", {
        body: JSON.stringify({
          clientId: stored.clientId,
          clientSecret: stored.clientSecret,
          code: callback.code,
          codeVerifier: stored.codeVerifier,
          mcpUrl: server.url ?? "",
          redirectUri: stored.redirectUri,
          state: stored.state,
          tokenEndpoint: stored.tokenEndpoint,
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });

      const exchangePayload = (await exchangeResponse.json()) as
        | {
            oauth: {
              accessToken: string;
              clientId: string;
              clientSecret?: string;
              expiresAt?: string;
              redirectUri: string;
              refreshToken?: string;
              scope?: string;
              tokenEndpoint: string;
              tokenType?: string;
            };
          }
        | { error?: string };

      if (!exchangeResponse.ok || !("oauth" in exchangePayload)) {
        throw new Error(
          "error" in exchangePayload ? exchangePayload.error ?? t("chat.mcpConnectFailed") : t("chat.mcpConnectFailed"),
        );
      }

      return {
        ...server,
        oauth: {
          ...server.oauth,
          ...exchangePayload.oauth,
        },
      };
    } finally {
      clearPendingMcpOAuth(payload.state);
    }
  }

  async function handleRetestServer(serverId: string) {
    const target = mcpServers.find((server) => server.id === serverId);
    if (!target) return;

    await revalidateServers([target]);
  }

  useEffect(() => {
    const enabledServers = mcpServers.filter((server) => server.enabled);
    if (!isHydrated || hasRevalidatedStoredServersRef.current || enabledServers.length === 0) {
      return;
    }

    hasRevalidatedStoredServersRef.current = true;
    void revalidateServers(enabledServers);
  }, [isHydrated, mcpServers, revalidateServers]);

  useEffect(() => {
    if (!isHydrated || mcpServers.length === 0) {
      return;
    }

    const intervalId = window.setInterval(() => {
      const now = Date.now();
      const dueServers = mcpServers.filter(
        (server) => server.enabled && now >= (nextAllowedRevalidationAtRef.current[server.id] ?? 0),
      );
      if (dueServers.length === 0) {
        return;
      }
      void revalidateServers(dueServers);
    }, MCP_REVALIDATION_INTERVAL_MS);

    const handleFocus = () => {
      if (document.visibilityState === "hidden") {
        return;
      }

      if (focusRevalidationTimeoutRef.current) {
        window.clearTimeout(focusRevalidationTimeoutRef.current);
      }

      focusRevalidationTimeoutRef.current = window.setTimeout(() => {
        const now = Date.now();
        const dueServers = mcpServers.filter(
          (server) => server.enabled && now >= (nextAllowedRevalidationAtRef.current[server.id] ?? 0),
        );
        if (dueServers.length === 0) {
          return;
        }

        void revalidateServers(dueServers);
      }, MCP_REVALIDATION_FOCUS_DEBOUNCE_MS);
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);

    return () => {
      window.clearInterval(intervalId);
      if (focusRevalidationTimeoutRef.current) {
        window.clearTimeout(focusRevalidationTimeoutRef.current);
      }
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
    };
  }, [isHydrated, mcpServers, revalidateServers]);

  function handleRemoveServer(serverId: string) {
    setMcpServers((current) => current.filter((server) => server.id !== serverId));
  }

  return {
    mcpServers,
    retestingServerIds,
    togglingServerIds,
    revalidateServers,
    handleImportServers,
    handleRemoveServer,
    handleRetestServer,
    handleSaveServer,
    handleToggleServerEnabled,
  };
}
