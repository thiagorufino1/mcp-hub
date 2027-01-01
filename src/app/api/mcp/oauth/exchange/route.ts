import { z } from "zod";

import { fail, readRequest } from "@/lib/api-route";
import { exchangeMcpOAuthCode } from "@/lib/mcp-oauth";
import { findOAuth } from "@/lib/oauth-pending";

const Body = z.object({ code: z.string().trim().min(1), state: z.string().trim().min(1), iss: z.string().max(2000).optional() });

export async function POST(request: Request) {
  const { data, response } = await readRequest(request, Body);
  if (response) return response;

  const entry = findOAuth(data.state);
  if (!entry) return fail("The sign-in expired. Try again.", 400);

  // RFC 9207: a code issued by another authorization server is not sent to this one's token endpoint.
  if (data.iss ? data.iss !== entry.issuer : entry.requiresIssuer) return fail("The sign-in answer is from another authorization server.", 400);

  try {
    const tokens = await exchangeMcpOAuthCode(entry.tokenEndpoint, { ...entry, code: data.code, state: data.state });
    entry.tokens = {
      accessToken: tokens.accessToken,
      clientId: entry.clientId,
      clientSecret: entry.clientSecret,
      expiresAt: tokens.expiresAt,
      redirectUri: entry.redirectUri,
      refreshToken: tokens.refreshToken,
      scope: tokens.scope,
      tokenEndpoint: entry.tokenEndpoint,
      authorizationServerUrl: entry.authorizationServerUrl,
      resource: entry.resource,
      resourceUrl: entry.mcpUrl,
      tokenType: tokens.tokenType ?? "Bearer",
    };
    // The tokens stay here until the server is saved.
    return Response.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
