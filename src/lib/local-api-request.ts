import { timingSafeEqual } from "node:crypto";

import { API_TOKEN_HEADER } from "./api-client.ts";

const LOOPBACK_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;

/** Room for a conversation with its attachments, and not much more. */
const MAX_BODY_BYTES = 45 * 1024 * 1024;

/** Set for each run by the CLI and by `npm run dev`. Without one, nothing is answered. */
function hasSessionToken(request: Request) {
  const expected = process.env.MCP_HUB_TOKEN;
  if (!expected) return false;

  const received = Buffer.from(request.headers.get(API_TOKEN_HEADER) ?? "");
  const wanted = Buffer.from(expected);
  return received.length === wanted.length && timingSafeEqual(received, wanted);
}

/**
 * The local API can start processes, so it only answers the app itself and local
 * non-browser clients. Call before reading the body of any POST route.
 */
export function rejectUnsafeApiRequest(request: Request): Response | undefined {
  const host = request.headers.get("host") ?? "";
  const origin = request.headers.get("origin");

  if (
    !LOOPBACK_HOST.test(host) ||
    (origin !== null && origin.toLowerCase() !== `http://${host.toLowerCase()}`) ||
    request.headers.get("sec-fetch-site") === "cross-site"
  ) {
    return Response.json({ error: "Forbidden." }, { status: 403 });
  }

  const mediaType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (mediaType !== "application/json") {
    return Response.json({ error: "Content-Type must be application/json." }, { status: 415 });
  }

  if (!hasSessionToken(request)) {
    return Response.json(
      { error: "Open MCP Playground using the link printed in the terminal." },
      { status: 401 },
    );
  }

  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return Response.json({ error: "The request is too large." }, { status: 413 });
  }

  return undefined;
}
