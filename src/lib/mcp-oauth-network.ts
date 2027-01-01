import { lookup as dnsLookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

import { isLoopbackHostname } from "./oauth-url.ts";

const MAX_REDIRECTS = 5;
const MAX_RESPONSE_BYTES = 1_000_000;
const TIMEOUT_MS = 15_000;

const reservedIPv4 = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) {
  reservedIPv4.addSubnet(network, prefix, "ipv4");
}

// IPv6 is public only inside global unicast, minus ranges that can wrap an IPv4 address.
const globalIPv6 = new BlockList();
globalIPv6.addSubnet("2000::", 3, "ipv6");
const reservedIPv6 = new BlockList();
reservedIPv6.addSubnet("2001::", 32, "ipv6");
reservedIPv6.addSubnet("2001:db8::", 32, "ipv6");
reservedIPv6.addSubnet("2002::", 16, "ipv6");

export function isPublicAddress(address: string) {
  switch (isIP(address)) {
    case 4:
      return !reservedIPv4.check(address, "ipv4");
    case 6:
      return globalIPv6.check(address, "ipv6") && !reservedIPv6.check(address, "ipv6");
    default:
      return false;
  }
}

type Address = { address: string; family: number };
type Resolve = (hostname: string) => Promise<Address[]>;

export type OAuthFetchInit = {
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  /** Only for discovery. Requests that carry credentials never follow redirects. */
  followRedirects?: boolean;
};

const systemResolve: Resolve = (hostname) => dnsLookup(hostname, { all: true });

function bareHostname(url: URL) {
  return url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
}

function blocked(url: URL, reason: string) {
  return new Error(`Blocked OAuth destination ${url.protocol}//${url.host}: ${reason}.`);
}

/**
 * Returns a fetch limited by the MCP URL the user typed. Remote servers dictate the
 * OAuth URLs, so every destination is checked, including the address actually dialed.
 */
export function createOAuthFetch(mcpUrl: string, options: { resolve?: Resolve } = {}) {
  const resolve = options.resolve ?? systemResolve;
  const mcp = new URL(mcpUrl);
  const mcpHost = bareHostname(mcp);
  const mcpIsLoopback = isLoopbackHostname(mcpHost);
  let mcpIsInternal: Promise<boolean> | undefined;

  function isMcpInternal() {
    mcpIsInternal ??= (async () => {
      if (mcpIsLoopback) return true;
      if (isIP(mcpHost)) return !isPublicAddress(mcpHost);
      const addresses = await resolve(mcpHost).catch(() => []);
      return addresses.some(({ address }) => !isPublicAddress(address));
    })();
    return mcpIsInternal;
  }

  async function send(url: URL, init: OAuthFetchInit) {
    const hostname = bareHostname(url);
    const loopback = isLoopbackHostname(hostname);

    if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback && mcpIsLoopback)) {
      throw blocked(url, "HTTPS is required");
    }

    // The only internal destination allowed is the host the user configured.
    const internalAllowed =
      (await isMcpInternal()) && (hostname === mcpHost || (loopback && mcpIsLoopback));
    const assertAllowed = (address: string) => {
      if (!internalAllowed && !isPublicAddress(address)) {
        throw blocked(url, "private or loopback address");
      }
    };

    // Literal addresses never reach the lookup hook.
    if (isIP(hostname)) assertAllowed(hostname);

    const lookup: LookupFunction = (name, lookupOptions, callback) => {
      resolve(name).then(
        (addresses) => {
          try {
            if (addresses.length === 0) throw blocked(url, "host did not resolve");
            addresses.forEach(({ address }) => assertAllowed(address));
          } catch (error) {
            callback(error as Error, "", 0);
            return;
          }
          if (lookupOptions.all) callback(null, addresses);
          else callback(null, addresses[0].address, addresses[0].family);
        },
        (error) => callback(error, "", 0),
      );
    };

    return new Promise<Response>((done, fail) => {
      const request = (url.protocol === "https:" ? https : http).request(
        url,
        {
          method: init.method ?? "GET",
          headers: { "User-Agent": "mcp-playground", ...init.headers },
          // A pooled socket could have been opened under another policy.
          agent: false,
          lookup,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
        (response) => {
          const chunks: Buffer[] = [];
          let size = 0;
          response.on("data", (chunk: Buffer) => {
            size += chunk.length;
            if (size > MAX_RESPONSE_BYTES) {
              request.destroy(new Error("OAuth response too large."));
              return;
            }
            chunks.push(chunk);
          });
          response.on("error", fail);
          response.on("end", () => {
            const status = response.statusCode ?? 502;
            const headers = new Headers();
            for (const [name, value] of Object.entries(response.headers)) {
              if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
            }
            const bodyless = status === 204 || status === 205 || status === 304;
            try {
              done(new Response(bodyless ? null : Buffer.concat(chunks), { status, headers }));
            } catch (error) {
              fail(error);
            }
          });
        },
      );
      request.on("error", fail);
      request.end(init.body);
    });
  }

  return async function oauthFetch(target: string | URL, init: OAuthFetchInit = {}) {
    let url = new URL(target);

    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const response = await send(url, init);
      const location = response.headers.get("location");

      if (response.status < 300 || response.status >= 400 || !location) {
        return response;
      }
      if (!init.followRedirects) {
        throw new Error(`OAuth request to ${url.host} was redirected, which is not allowed.`);
      }
      url = new URL(location, url);
    }

    throw new Error("OAuth discovery exceeded the redirect limit.");
  };
}
