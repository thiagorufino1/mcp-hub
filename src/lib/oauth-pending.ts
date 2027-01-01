/** An OAuth sign-in in progress. The verifier and the tokens stay here; the browser holds the state. */
import type { McpOAuthConfig } from "@/types/mcp";

export type PendingOAuth = {
  createdAt: number;
  mcpUrl: string;
  clientId: string;
  clientSecret?: string;
  codeVerifier: string;
  redirectUri: string;
  tokenEndpoint: string;
  authorizationServerUrl: string;
  issuer: string;
  requiresIssuer: boolean;
  scope?: string;
  resource?: string;
  tokens?: McpOAuthConfig;
};

const LIFETIME_MS = 10 * 60_000;
const holder = globalThis as typeof globalThis & { oauthPending?: Map<string, PendingOAuth> };
const pending = () => (holder.oauthPending ??= new Map());

export function rememberOAuth(state: string, entry: Omit<PendingOAuth, "createdAt">) {
  for (const [key, value] of pending()) if (Date.now() - value.createdAt > LIFETIME_MS) pending().delete(key);
  pending().set(state, { ...entry, createdAt: Date.now() });
}

export function findOAuth(state: string) {
  const entry = pending().get(state);
  return entry && Date.now() - entry.createdAt <= LIFETIME_MS ? entry : undefined;
}

/** The tokens of a finished sign-in, once, and only for the address they were asked for. */
export function takeAuthorized(state: string, mcpUrl: string) {
  const entry = findOAuth(state);
  if (!entry?.tokens || entry.mcpUrl !== mcpUrl) throw new Error("The sign-in expired. Try again.");
  pending().delete(state);
  return entry.tokens;
}
