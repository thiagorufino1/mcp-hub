import { spawn, spawnSync } from "child_process";
import http from "http";

const port = 3310;
const baseUrl = `http://127.0.0.1:${port}`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForReady(url, timeoutMs = 30000) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    try {
      const response = await fetch(`${url}/chat`, { redirect: "manual" });
      if (response.ok || response.status === 307 || response.status === 308) {
        return true;
      }
    } catch {
      // Server not ready yet.
    }

    await sleep(500);
  }

  return false;
}

const child = spawn(process.execPath, ["bin/mcp-portal.mjs", "--port", String(port), "--no-open"], {
  env: {
    ...process.env,
    FORCE_COLOR: "0",
  },
  stdio: ["ignore", "pipe", "pipe"],
});

let stdout = "";
let stderr = "";

child.stdout.on("data", (chunk) => {
  stdout += chunk.toString();
});

child.stderr.on("data", (chunk) => {
  stderr += chunk.toString();
});

let success = false;
try {
  const ready = await waitForReady(baseUrl);

  if (!ready) {
    throw new Error(`Smoke test timed out.\nstdout:\n${stdout}\nstderr:\n${stderr}`);
  }

  // The CLI prints the link, with the token, once the server answers.
  let token;
  for (let attempt = 0; attempt < 60 && !token; attempt += 1) {
    token = /#token=([\w-]+)/.exec(stdout)?.[1];
    if (!token) await sleep(500);
  }
  if (!token) {
    throw new Error(`CLI did not print the token link.\nstdout:\n${stdout}`);
  }

  const unauthenticated = await fetch(`${baseUrl}/api/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  if (unauthenticated.status !== 401) {
    throw new Error(`Request without token returned HTTP ${unauthenticated.status}, expected 401.`);
  }

  const response = await fetch(`${baseUrl}/api/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-mcp-hub-token": token },
    body: JSON.stringify({ messageId: "smoke", feedback: "up", content: "ok" }),
  });

  if (!response.ok) {
    throw new Error(`Smoke test API request failed with HTTP ${response.status}.`);
  }

  const page = await fetch(`${baseUrl}/chat`);
  for (const [name, expected] of [["x-frame-options", "DENY"], ["x-content-type-options", "nosniff"]]) {
    if (page.headers.get(name) !== expected) {
      throw new Error(`Missing header ${name}: ${expected}.`);
    }
  }

  const apiRoutes = ["chat", "feedback", "llm/test", "mcp/call", "mcp/inspect", "mcp/log", "mcp/prompt", "mcp/resource", "mcp/oauth/start", "mcp/oauth/exchange"];
  for (const route of apiRoutes) {
    for (const [headers, expected] of [
      [{ "Content-Type": "text/plain" }, 415],
      [{ "Content-Type": "application/json", Origin: "https://attacker.example" }, 403],
    ]) {
      const rejected = await fetch(`${baseUrl}/api/${route}`, { method: "POST", headers, body: "{}" });
      if (rejected.status !== expected) {
        throw new Error(`/api/${route} returned HTTP ${rejected.status}, expected ${expected}.`);
      }
    }
  }

  // fetch cannot override Host, so DNS rebinding is checked with node:http.
  const reboundStatus = await new Promise((resolve, reject) => {
    const request = http.request(
      `${baseUrl}/api/feedback`,
      { method: "POST", headers: { Host: "attacker.example", "Content-Type": "application/json" } },
      (res) => {
        res.resume();
        resolve(res.statusCode);
      },
    );
    request.on("error", reject);
    request.end("{}");
  });
  if (reboundStatus !== 403) {
    throw new Error(`Foreign Host returned HTTP ${reboundStatus}, expected 403.`);
  }

  console.log(`Smoke test OK at ${baseUrl}`);
  success = true;
} catch (err) {
  console.error(err);
} finally {
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
      stdio: "ignore",
    });
  } else {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch (e) {
      child.kill("SIGKILL");
    }
  }
  await new Promise((resolve) => {
    child.once("close", resolve);
    setTimeout(resolve, 2000);
  });
  process.exit(success ? 0 : 1);
}
