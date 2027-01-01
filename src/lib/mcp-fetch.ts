/**
 * The fetch given to the HTTP transports of remote MCP servers. Local and private servers are
 * legitimate here; cloud metadata and other link-local addresses never are, and the configured
 * headers must not follow a redirect to somewhere else. Requests are made with node:http, not
 * fetch, because only there can the connection be pinned to the addresses that were checked.
 */
import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { pipeline, Readable, Transform } from "node:stream";

const MAX_REDIRECTS = 3;
const MAX_BYTES = 20 * 1024 * 1024;

/** Stops a reply that would fill the memory. An event stream stays open, so there the limit is per event. */
function limited(response: Readable, maxBytes: number, events: boolean) {
  let size = 0;
  let last = 0;
  const counter = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      // A blank line ends an event; \n\n or \r\n\r\n, possibly split between two chunks.
      let end = -1;
      if (events) {
        for (let index = 0; index < chunk.length; index += 1) {
          if (chunk[index] === 13) continue;
          if (chunk[index] === 10 && last === 10) end = index;
          last = chunk[index];
        }
      }
      size = end < 0 ? size + chunk.length : chunk.length - end - 1;
      if (size > maxBytes) done(new Error("The reply of the MCP server is too large."));
      else done(null, chunk);
    },
  });
  // Errors reach whoever reads the body, and both ends are closed.
  return pipeline(response, counter, () => undefined);
}

/**
 * Not `Readable.toWeb`: when the reader gives up on a body, that one can still push a chunk into the
 * closed stream and throw where nothing catches it.
 */
function webBody(stream: Readable) {
  let open = true;
  const settle = (action: () => void) => {
    if (!open) return;
    open = false;
    action();
  };
  return new ReadableStream<Uint8Array>({
    start(controller) {
      stream.on("data", (chunk: Buffer) => {
        if (!open) return;
        controller.enqueue(new Uint8Array(chunk));
        if ((controller.desiredSize ?? 1) <= 0) stream.pause();
      });
      stream.on("end", () => settle(() => controller.close()));
      stream.on("error", (error) => settle(() => controller.error(error)));
      stream.on("close", () => settle(() => controller.error(new Error("The connection to the MCP server closed."))));
    },
    pull: () => void stream.resume(),
    cancel() {
      open = false;
      stream.destroy();
    },
  });
}

const linkLocal = new BlockList();
linkLocal.addSubnet("169.254.0.0", 16, "ipv4");
linkLocal.addSubnet("fe80::", 10, "ipv6");
// The AWS metadata service over IPv6.
linkLocal.addAddress("fd00:ec2::254", "ipv6");

const loopback = new BlockList();
loopback.addSubnet("127.0.0.0", 8, "ipv4");
loopback.addAddress("::1", "ipv6");

type Address = { address: string; family: number };
type Resolve = (hostname: string) => Promise<Address[]>;

const systemResolve: Resolve = (hostname) => lookup(hostname, { all: true });

/** "fetch failed" says nothing. The query is left out of the address: it may carry a key. */
function unreachable(url: URL, error: unknown) {
  const code = (error as { code?: string })?.code;
  if (!code) return error;
  return new Error(`Could not reach ${url.origin}${url.pathname} (${code}). Check that the server is running and the address is right.`, { cause: error });
}

/** One request, connected only to `addresses`: the name is not looked up a second time. */
function send(url: URL, init: RequestInit, addresses: Address[], maxBytes: number) {
  const headers: Record<string, string> = { ...Object.fromEntries(new Headers(init.headers)), "accept-encoding": "identity" };
  const body = init.body === undefined || init.body === null ? undefined : String(init.body);
  if (body !== undefined) headers["content-length"] = String(Buffer.byteLength(body));

  const pinned: LookupFunction = (name, options, callback) => {
    if (addresses.length === 0) callback(Object.assign(new Error(`${name} did not resolve`), { code: "ENOTFOUND" }), "", 0);
    else if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  };

  return new Promise<Response>((done, fail) => {
    const request = (url.protocol === "https:" ? https : http).request(
      url,
      // A pooled socket could have been opened after another check.
      { method: init.method ?? "GET", headers, agent: false, lookup: pinned, signal: init.signal ?? undefined },
      (response) => {
        // Anything thrown here would be uncaught: a status such as 999 is refused by Response.
        try {
          const status = response.statusCode ?? 502;
        const received = new Headers();
        for (const [name, value] of Object.entries(response.headers)) {
          if (value !== undefined) received.set(name, Array.isArray(value) ? value.join(", ") : value);
        }
        const bodyless = status === 204 || status === 205 || status === 304 || init.method === "HEAD";
        if (bodyless) response.resume();
          const events = /^text\/event-stream/i.test(String(response.headers["content-type"] ?? ""));
          const body = bodyless ? null : webBody(limited(response, maxBytes, events));
          done(new Response(body, { status, headers: received }));
        } catch (error) {
          response.destroy();
          fail(error);
        }
      },
    );
    request.on("error", (error) => fail(init.signal?.aborted ? init.signal.reason : error));
    request.end(body);
  });
}

export function createMcpFetch({ resolve = systemResolve, hasCredentials = false, maxBytes = MAX_BYTES }: { resolve?: Resolve; hasCredentials?: boolean; maxBytes?: number } = {}) {
  async function check(url: URL) {
    const blocked = () => new Error(`Blocked MCP destination ${url.protocol}//${url.host}.`);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw blocked();
    const host = url.hostname.replace(/^\[|\]$/g, "");
    // A name that does not resolve is left for fetch to report.
    const addresses = isIP(host) ? [{ address: host, family: isIP(host) }] : await resolve(host).catch(() => []);
    // BlockList also matches IPv4 rules against IPv4-mapped IPv6 addresses.
    const inside = (list: BlockList) => ({ address, family }: Address) => list.check(address, family === 6 ? "ipv6" : "ipv4");
    if (addresses.some(inside(linkLocal))) throw blocked();
    if (url.username || url.password) throw new Error(`Put the credentials of ${url.host} in a header, not in the address.`);
    if (hasCredentials && url.protocol === "http:" && !addresses.every(inside(loopback))) {
      throw new Error(`Blocked MCP destination http://${url.host}. Credentials are only sent over HTTP to this machine; use HTTPS.`);
    }
    return addresses;
  }

  return async function mcpFetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
    let url = new URL(input);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const addresses = await check(url);
      const response = await send(url, init, addresses, maxBytes).catch((error) => {
        throw unreachable(url, error);
      });
      const location = response.headers.get("location");
      if (response.status < 300 || response.status >= 400 || !location) return response;

      const next = new URL(location, url);
      const keepsRequest = response.status === 307 || response.status === 308 || (init.method ?? "GET") === "GET";
      if (next.origin !== url.origin || !keepsRequest) {
        throw new Error(`Refused a redirect from ${url.host} to ${next.host}. Use the final URL of the MCP server.`);
      }
      url = next;
    }
    throw new Error("Too many redirects from the MCP server.");
  };
}
