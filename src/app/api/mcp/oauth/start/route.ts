import { rejectUnsafeApiRequest } from "@/lib/local-api-request";
import { rememberOAuth } from "@/lib/oauth-pending";
import { redactServer } from "@/lib/secrets";
import { allServers } from "@/lib/store";
import {
  buildMcpOAuthAuthorizationUrl,
  createPkcePair,
  discoverMcpOAuth,
  registerMcpOAuthClient,
} from "@/lib/mcp-oauth";

import { z } from "zod";

const OAuthStartSchema = z.object({
  clientName: z.string().trim().min(1).optional().default("MCP Playground"),
  clientUri: z.string().trim().url().optional(),
  clientId: z.string().trim().min(1).optional(),
  redirectUri: z.string().trim().url(),
  resourceUrl: z.string().trim().url(),
  scope: z.string().trim().optional(),
});

export async function POST(request: Request) {
  const rejected = rejectUnsafeApiRequest(request);
  if (rejected) return rejected;

  let body: z.infer<typeof OAuthStartSchema>;

  try {
    body = OAuthStartSchema.parse(await request.json());
  } catch {
    return Response.json({ error: "Invalid OAuth request." }, { status: 400 });
  }

  // The browser only has the address with its keys hidden.
  const resourceUrl = allServers().find((server) => redactServer(server).url === body.resourceUrl)?.url ?? body.resourceUrl;

  try {
    const discovery = await discoverMcpOAuth(resourceUrl);
    const { codeChallenge, codeVerifier } = await createPkcePair();
    const state = crypto.randomUUID();

    // A registered client signs in again with the secret it was given, which only the backend has.
    const known = allServers().find((server) => server.url === resourceUrl && server.oauth?.clientId === body.clientId)?.oauth;
    const registration =
      body.clientId
        ? {
            clientId: body.clientId,
            clientSecret: known?.clientSecret,
          }
        : await registerMcpOAuthClient(discovery, {
            clientName: body.clientName,
            clientUri: body.clientUri,
            redirectUri: body.redirectUri,
          });

    if (!registration?.clientId) {
      return Response.json(
        {
          error:
            "OAuth client registration failed. Configure a server that supports dynamic client registration or use a static client id.",
        },
        { status: 422 },
      );
    }

    const authorizationUrl = buildMcpOAuthAuthorizationUrl(discovery, {
      clientId: registration.clientId,
      codeChallenge,
      redirectUri: body.redirectUri,
      scope: body.scope,
      state,
    });

    rememberOAuth(state, {
      mcpUrl: resourceUrl,
      clientId: registration.clientId,
      clientSecret: "clientSecret" in registration ? registration.clientSecret : undefined,
      resource: discovery.resourceUrl,
      codeVerifier,
      redirectUri: body.redirectUri,
      tokenEndpoint: discovery.tokenEndpoint,
      authorizationServerUrl: discovery.authorizationServerUrl,
      issuer: discovery.issuer,
      requiresIssuer: discovery.requiresIssuer,
      scope: body.scope,
    });

    // The verifier and the client secret stay in the backend.
    return Response.json({ authorizationUrl, state });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "OAuth start failed." },
      { status: 422 },
    );
  }
}
