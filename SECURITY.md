# Security Policy

## Runtime model

`mcp-playground` is a local-first CLI application. The supported deployment model is loopback-only access on:

- `127.0.0.1`
- `localhost`
- `::1`

Binding the web server to a non-local interface is intentionally blocked in the public package because MCP `stdio` integrations can launch local processes and must not be exposed to other devices on the network.

## Access to the local API

Every `/api` route requires the token created for the run (by the CLI, or by `npm run dev`), a loopback `Host`, no foreign `Origin` and a JSON body. Without a token configured, nothing is answered. The token is in the link that opens the app; on a shared machine, other users may be able to see the browser's command line.

## Sensitive data

- Model keys, MCP headers, environment variables and OAuth tokens are kept in the memory of the local server. The app writes none of them to disk on its own, and a restart forgets them. A backup you export holds keys only when you give it a password, encrypted with it
- The browser receives masked views and sends back ids. Stored values are never returned
- The browser's storage holds preferences (theme, language, system prompts) and, for the tab only, the access token of the run. No provider or server credentials
- Secrets recognized in a server's URL or command arguments are masked, but not every form can be recognized. Prefer headers or environment variables
- The MCP log masks password and token fields, but server responses may still hold sensitive data

## Tool execution

- A tool runs only if it is enabled and either allowed or approved for that call. Approvals are signed, bound to the tool, its arguments, the server's connection and sign-in, and usable once. This is checked again right before the call
- The chat and the MCP Inspector follow the same rules
- MCP `stdio` servers are processes running with the permissions of the user who started the app. There is no sandbox

## Known limits

- Link-local and cloud metadata addresses are blocked for remote MCP servers. Other private addresses are allowed, because local servers are a normal use
- A backup file decides what is imported. Read the preview, and only import files you trust
- There is no rate limiting; the API is reachable only with the token
- The Content Security Policy allows inline scripts and styles, which Next.js needs
- The descriptions of MCP tools reach the model, so a malicious server can try to mislead it

## Safe usage guidance

- Only connect to MCP servers you trust
- Treat MCP `stdio` commands as equivalent to running local programs on your machine
- Do not attempt to bypass the loopback-only restriction in the public CLI
- Do not proxy this app to untrusted networks without adding your own authentication and isolation layer
