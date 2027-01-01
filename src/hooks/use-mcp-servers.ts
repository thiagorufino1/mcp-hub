"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { apiPost } from "@/lib/api-client";
import { openOAuthWindow, waitForMcpOAuthCallback } from "@/lib/mcp-oauth-browser";
import { MASK } from "@/lib/secrets";
import type { ToolPolicies, ToolPolicy } from "@/lib/tool-policy";
import type { McpServerConfig } from "@/types/mcp";

const CHECK_INTERVAL_MS = 20000;

type Snapshot = { servers: McpServerConfig[]; policies: ToolPolicies };

/** The MCP servers as the backend knows them, without their secrets, and the actions on them. */
export function useMcpServers() {
  const { t } = useAppPreferences();
  const [{ servers, policies }, setSnapshot] = useState<Snapshot>({ servers: [], policies: {} });
  const [retestingServerIds, setRetesting] = useState<string[]>([]);
  const [togglingServerIds, setToggling] = useState<string[]>([]);
  const latest = useRef<McpServerConfig[]>([]);

  useEffect(() => {
    latest.current = servers;
  }, [servers]);

  const send = useCallback(async <Extra = object>(body: Record<string, unknown>) => {
    const data = await apiPost<Snapshot & Extra>("/api/mcp/servers", body);
    setSnapshot({ servers: data.servers, policies: data.policies });
    return data;
  }, []);

  const track = useCallback(async (set: typeof setRetesting, id: string, action: () => Promise<unknown>) => {
    set((current) => [...new Set([...current, id])]);
    try {
      await action();
    } catch {
      // The server row shows the state the backend reports.
    } finally {
      set((current) => current.filter((item) => item !== id));
    }
  }, []);

  const checkEnabled = useCallback(() => {
    if (document.visibilityState === "hidden") return;
    for (const server of latest.current) {
      if (server.enabled) void send({ action: "check", id: server.id, source: "check" }).catch(() => undefined);
    }
  }, [send]);

  useEffect(() => {
    send({ action: "list" }).catch(() => undefined);
    const interval = window.setInterval(checkEnabled, CHECK_INTERVAL_MS);
    window.addEventListener("focus", checkEnabled);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", checkEnabled);
    };
  }, [checkEnabled, send]);

  /** Signs in at the server's authorization server. The code and the tokens stay in the backend. */
  async function signIn(server: McpServerConfig) {
    const popup = openOAuthWindow();
    const { authorizationUrl, state } = await apiPost<{ authorizationUrl: string; state: string }>("/api/mcp/oauth/start", {
      clientName: server.oauth?.clientName?.trim() || "MCP Playground",
      clientId: server.oauth?.clientId?.trim() || undefined,
      clientUri: window.location.origin,
      redirectUri: new URL("/oauth/callback", window.location.origin).toString(),
      resourceUrl: server.url ?? "",
      scope: server.oauth?.scope?.trim() || undefined,
    }).catch((error) => {
      popup?.close();
      throw error;
    });
    const callback = await waitForMcpOAuthCallback(state, authorizationUrl, { popup });
    if (callback.error) throw new Error(callback.errorDescription || callback.error);
    if (!callback.code) throw new Error("OAuth callback missing authorization code.");
    await apiPost("/api/mcp/oauth/exchange", { code: callback.code, state, iss: callback.iss });
    return state;
  }

  async function reauthorize(id: string) {
    const server = latest.current.find((item) => item.id === id);
    if (!server) return;
    await track(setRetesting, id, async () => {
      const oauthState = await signIn(server);
      // The sign-in waits on the person, who may have turned the server off, removed it or changed it meanwhile.
      const current = latest.current.find((item) => item.id === id);
      if (!current?.enabled || current.url !== server.url) return;
      await send({ action: "save", server: current, oauthState });
    });
  }

  return {
    mcpServers: servers,
    policies,
    retestingServerIds,
    togglingServerIds,
    /** Opens the authorization window again for a server whose sign-in expired. Needs a click. */
    reauthorize,
    handleRetestServer: async (id: string) => {
      // Already known to be expired: sign in right away, while the click still allows a window.
      if (latest.current.find((server) => server.id === id)?.needsAuth) return reauthorize(id);
      let expired = false;
      await track(setRetesting, id, async () => {
        const data = await send({ action: "check", id, source: "test" });
        expired = Boolean(data.servers.find((server) => server.id === id)?.needsAuth);
      });
      if (expired) await reauthorize(id);
    },
    handleToggleServerEnabled: (id: string) =>
      track(setToggling, id, () => send({ action: "enable", id, enabled: !latest.current.find((s) => s.id === id)?.enabled })),
    handleRemoveServer: (id: string) => send({ action: "remove", id }),
    refresh: () => send({ action: "list" }),
    importConfig: (text: string) => send<{ imported: string[]; unexpanded: string[] }>({ action: "import", text }),
    setPolicy: (serverId: string, tool: string | string[], change: { policy?: ToolPolicy; enabled?: boolean; fingerprint?: string }) =>
      send({ action: "policy", id: serverId, tool, ...change }),
    handleSaveServer: async (server: McpServerConfig) => {
      const before = latest.current.find((item) => item.id === server.id);
      const signedIn =
        server.oauth?.accessToken === MASK &&
        before?.url === server.url &&
        (before?.oauth?.scope ?? "") === (server.oauth?.scope ?? "") &&
        (before?.oauth?.clientId ?? "") === (server.oauth?.clientId ?? "");
      // Nothing is contacted for a server that is off; it asks for the sign-in once turned on.
      const oauthState = server.enabled && server.authMode === "oauth" && server.transport !== "stdio" && !signedIn ? await signIn(server) : undefined;
      try {
        await send({ action: "save", server, oauthState });
      } catch (error) {
        throw new Error(error instanceof Error ? error.message : t("chat.mcpConnectFailed"));
      }
    },
  };
}
