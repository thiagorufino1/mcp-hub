// `npm run dev` and `npm start`: the local API always requires the token of this run.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

const mode = process.argv[2] === "start" ? "start" : "dev";
const port = process.env.PORT ?? "3000";
const token = process.env.MCP_HUB_TOKEN ?? randomBytes(32).toString("base64url");
const next = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));

console.log(`\n  Open this link (it carries the access token):\n  http://127.0.0.1:${port}/#token=${token}\n`);

spawn(process.execPath, [next, mode, "--hostname", "127.0.0.1", "--port", port], {
  stdio: "inherit",
  env: { ...process.env, MCP_HUB_TOKEN: token },
}).on("close", (code) => process.exit(code ?? 0));
