#!/usr/bin/env node
import { spawn } from "child_process";
import { randomBytes } from "crypto";
import { existsSync } from "fs";
import { dirname, join } from "path";
import open from "open";
import { fileURLToPath } from "url";
import { findFreePort, parsePort } from "./port.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const serverPath = join(__dirname, "..", ".next", "standalone", "server.js");
const localHosts = new Set(["127.0.0.1", "localhost", "::1"]);
const args = process.argv.slice(2);
const shouldOpenBrowser = !args.includes("--no-open");

if (args.includes("--help") || args.includes("-h")) {
  console.log(`
  mcp-playground - local web UI for MCP servers and LLM chat

  Usage:
    npx @thiagorufino/mcp-playground [options]

  Options:
    --port <number>   Port to listen on (default: 3000, auto-increments if taken)
    --host <address>  Local host to bind to (default: 127.0.0.1)
    --no-open         Start server without opening the browser
    -h, --help        Show this help message

  Examples:
    npx @thiagorufino/mcp-playground
    npx @thiagorufino/mcp-playground --port 4000
    npx @thiagorufino/mcp-playground --host localhost --port 3000
    npx @thiagorufino/mcp-playground --no-open
`);
  process.exit(0);
}

const portFlagIndex = args.indexOf("--port");
const requestedPort =
  portFlagIndex !== -1 && args[portFlagIndex + 1]
    ? parsePort(args[portFlagIndex + 1])
    : 3000;

const hostFlagIndex = args.indexOf("--host");
const hostArgument =
  hostFlagIndex !== -1 && args[hostFlagIndex + 1]
    ? args[hostFlagIndex + 1]
    : "127.0.0.1";
// "localhost" can mean ::1 for the browser and 127.0.0.1 for the server; another program could hold the other one.
const requestedHost = hostArgument === "localhost" ? "127.0.0.1" : hostArgument;

if (requestedPort === null) {
  console.error("Invalid --port value. Use integer between 1 and 65535.");
  process.exit(1);
}

if (!localHosts.has(requestedHost)) {
  console.error(
    `Refusing unsafe non-local host "${requestedHost}". Bind only to localhost, 127.0.0.1, or ::1.`,
  );
  process.exit(1);
}

if (!existsSync(serverPath)) {
  console.error(`Standalone server not found at ${serverPath}. Rebuild package before running.`);
  process.exit(1);
}

async function waitForServer(url, maxMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status < 500) return true;
    } catch {
      // Server not ready yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

const port = await findFreePort(requestedPort, requestedHost).catch((error) => {
  console.error(`Could not listen on ${requestedHost}:${requestedPort}: ${error.message}`);
  process.exit(1);
});
const url = `http://${requestedHost === "::1" ? "[::1]" : requestedHost}:${port}`;

// Other local processes can reach the port, but only the link below carries the token.
const token = randomBytes(32).toString("base64url");
const appUrl = `${url}/#token=${token}`;

console.log(`\n  mcp-playground starting on ${url} ...\n`);

const child = spawn(process.execPath, [serverPath], {
  env: {
    ...process.env,
    PORT: String(port),
    HOSTNAME: requestedHost,
    NODE_ENV: "production",
    MCP_HUB_TOKEN: token,
  },
  stdio: "inherit",
});

child.on("error", (err) => {
  console.error("Failed to start server:", err.message);
  process.exit(1);
});

child.on("close", (code) => process.exit(code ?? 0));

const ready = await waitForServer(url);
if (ready) {
  if (shouldOpenBrowser) {
    console.log(`  Ready - opening ${appUrl}\n`);
    await open(appUrl).catch((error) => {
      console.error("  Browser open failed. Open manually:", appUrl);
      console.error(`  Reason: ${error.message}`);
    });
  } else {
    console.log(`  Ready - browser auto-open disabled. Visit ${appUrl}\n`);
  }
} else {
  console.error("  Server did not respond in time. Open manually:", appUrl);
}
