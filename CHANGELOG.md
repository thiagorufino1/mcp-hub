# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] - 2027-01-01

Major release: MCP Hub becomes MCP Playground, with a new interface, an MCP Inspector, tool approval and credentials kept out of the browser. The npm package is now `@thiagorufino/mcp-playground`.

### Upgrading from 1.x
- Run `npx @thiagorufino/mcp-playground`; `@thiagorufino/mcp-hub` gets no more releases
- Requires Node.js 24.15 or later
- Models and MCP servers saved in the browser by 1.x are deleted on the first start, because they held keys. Add them again
- Keys and servers now live in the memory of the local server: stopping it forgets them. Export a backup to keep them
- Conversations are no longer saved. History kept by 1.x stays unused in the browser; clear the site data to remove it
- Tools now ask for approval before they run
- Your own system prompt is kept if you open the app on the same address

### Fixed
- A rotating OAuth refresh token is spent once and the new one is kept, even if the request that renewed it fails
- Closing an HTTP connection ends the session on the server; Stop cancels a running tool
- OAuth discovery tries the path of the server first, skips non-JSON answers, and sends `resource` with token requests
- Signing in again keeps the secret of a registered client
- A structured tool result is no longer sent to the model twice
- Errors read as sentences instead of JSON, and the server's are translated to Portuguese
- The chat keeps one MCP session per server, so servers that hold state between calls keep it
- Long conversations leave out the oldest turns instead of failing
- The sign-in window opens on the click, so the browser does not block it
- A tool turned off while its server is connecting no longer runs
- Large backups can be imported: the screen accepts the same size as the server
- Publishing: actions pinned by commit, dependency audit, tag must be on main; the smoke test runs the installed package

### Security
- Credentials moved from the browser to the memory of the local server
- Every tool call needs approval unless the tool is allowed; the check happens on the server
- The access token is also required in development
- Content Security Policy, request size limit, and blocking of metadata addresses and cross-host redirects for remote MCP servers
- An approval is only valid for the server configuration it was asked about, and only once
- Remote MCP connections use the address that was checked (no second DNS lookup)
- Secrets in server URLs and command arguments are masked
- Credentials are sent over plain HTTP only to this machine
- OAuth checks the issuer and the resource of a server; keys and tokens stay with the address they were given for; a running reply re-checks the server and the permission before each call; importing a backup shows model addresses, asks before using a new one and takes OAuth sign-ins only when asked; saving a disabled server contacts nothing; size and time limits for MCP responses, logs and PDFs; the release job that holds the npm credentials no longer builds third-party code

### Added
- Backup: export and import models, MCP servers, tool policies, prompt and preferences (keys only encrypted with a password)
- Connection diagnosis for models and MCP servers, step by step, without running tools
- Usage panel: filters by model and server, time to first token, failed calls and errors
- KPI cards in replies when asked for
- Amazon Bedrock accepts a session token (temporary credentials)
- MCP Inspector: test servers directly, without a model
- Several model configurations, attachments (images, PDF, text) and usage chart
- Default system prompt in the selected language, and a thinking indicator while the reply starts
- Switches per server and per tool
- Tools grouped into read-only and write/delete, with one approval menu per group

### Changed
- Replies are rendered with the assistant-ui markdown component
- Tool names shown to the model use the server name
- Charts of older replies are no longer resent to the model
- "Test connection" was replaced by the diagnosis
- New interface under the name MCP Playground: header, collapsible sidebar, and windows for models, servers, prompt, usage and backup
- Light, dark or system theme, and English or Portuguese (Brazil)
- An About window with the features and the version
- Requires Node.js 24.15 or later; AI SDK 7
- The build and publish workflows use npm 10.9.11
- Much smaller requests: a short default prompt, and the chart format sent only to conversations about charts
- Copy the whole conversation

### Removed
- The classic chat, its setup screen and its routes
- The "Helpful / Not helpful" feedback buttons and their route
- The demo mode that answered without a model

## [1.0.10] - 2026-12-31

Security release. Updating is recommended for everyone on 1.0.9 or earlier.

### Security
- The local API accepts only the app itself and local JSON clients, and the CLI adds a per-run access token
- Stricter validation of OAuth endpoints
- `dev` and `start` listen on 127.0.0.1 only, security headers were added and the CLI port is validated
- Dependencies updated

### Added
- Import of MCP servers from `mcp.json` (added disabled)
- MCP message log with masked credentials
- MCP prompts and resources

### Changed
- Visual refresh of the chat
- An internal MCP server that signs in through a different internal host, or over plain HTTP outside this machine, is now blocked

### Fixed
- Streaming no longer drops events when a separator is split across chunks

## [1.0.9] - 2026-05-04

### Added
- OAuth support for remote MCP servers over HTTP transports
- MCP OAuth discovery that follows protected-resource metadata, authorization-server metadata, and path-based discovery variants
- Automatic OAuth token refresh and single-retry handling for expired remote MCP sessions

### Changed
- MCP server dialog now separates custom headers from authentication options
- OAuth-related UI copy now stays language-aware and provider-neutral
- Wide Markdown tables now render with horizontal scrolling instead of breaking the chat layout

### Fixed
- OAuth callback flow now works with popup-based auth handoff
- Local session storage remains the only persistence layer for sensitive browser-side config

## [1.0.8] - 2026-04-27

### Changed
- npm package metadata refined with a clearer description focused on local LLM and MCP server testing
- npm keywords updated to improve package discoverability around MCP, tool calling, and chat UI workflows
- README branding and introductory copy aligned with the published package metadata

---

## [1.0.7] - 2026-04-27

### Changed
- Responsive chat layout refined for desktop scaling scenarios such as Windows 125% / 150% / 175%
- Sidebar width now scales more smoothly across intermediate desktop breakpoints, with better balance between chat width and control panels
- Topbar and main chat container now use aligned width constraints for more consistent desktop composition
- Mobile/tablet settings drawer now uses a stronger overlay and more solid panel background for better readability
- LLM token usage unavailable state now uses a clearer warning-style visual treatment

### Fixed
- Demo-mode fallback responses now respect the selected UI language, including Portuguese (`pt-BR`)

---

## [1.0.6] - 2026-04-23

### Added
- README screenshot preview for the chat interface
- README note for token usage tracking in chat

### Changed
- Topbar now includes a reset action with confirmation to clear local session and UI state

---

## [1.0.5] - 2026-04-23

### Changed
- Default theme changed to light
- System Prompt terminology (previously "Instructions") in PT-BR and EN
- GitHub links corrected across all files
- App version in frontend now reflects npm package version automatically

### Fixed
- npm publish pipeline: OTP error resolved with Automation token
- npm publish: provenance requires public repository (repo made public)

---

## [1.0.4] - 2026-04-23

Versions 1.0.1 to 1.0.3 were not published to npm; their changes are part of this one.

### Added
- Logos of the LLM providers

### Changed
- Repository links point to `mcp-hub`
- Package size limit raised to 50 MB

### Fixed
- CI and publishing workflows: Node.js version, peer dependencies, step order and npm token authentication
- The smoke test no longer hangs in CI

---

## [1.0.0] - 2026-04-22

### Added
- Local web UI for testing LLMs, MCP servers, tools, and chat workflows
- Support for 10 LLM providers: Anthropic, AWS Bedrock, Microsoft Foundry, DeepSeek, Google Gemini, Groq, Mistral, Ollama, OpenAI, xAI
- MCP server connections over stdio, SSE, and Streamable HTTP transports
- Streaming chat with multi-turn history, System Prompt support, and tool activity trace
- Chart rendering via fenced `chart` code blocks
- Audio input support
- i18n support for English and Portuguese (pt-BR)
- `--port` and `--host` CLI flags
- `--help` / `-h` CLI flag
- Automatic browser launch on startup
- Public npm packaging for `@thiagorufino/mcp-hub`
- Package validation scripts for manifest checks, smoke tests, and tarball verification
- Loopback-only host enforcement for the public CLI
- Session-scoped storage for LLM credentials and MCP auth-sensitive configuration
