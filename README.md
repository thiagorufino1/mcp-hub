<p align="center">
  <img src="assets/social-preview.png" alt="MCP Playground: choose a model, add your MCP servers, chat and inspect" width="100%">
</p>

# MCP Playground

[![npm version](https://img.shields.io/npm/v/@thiagorufino/mcp-playground?color=blue)](https://www.npmjs.com/package/@thiagorufino/mcp-playground)
[![npm downloads](https://img.shields.io/npm/d18m/@thiagorufino/mcp-playground?color=blue)](https://www.npmjs.com/package/@thiagorufino/mcp-playground)
[![CI](https://github.com/thiagorufino1/mcp-playground/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thiagorufino1/mcp-playground/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/node-%E2%89%A5%2024.15-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](./LICENSE)

A local playground for MCP servers. Chat with an LLM that uses your tools, or run them directly in the MCP Inspector with no model at all. You decide which tools can run, and you see the arguments and results of each call.

```bash
npx @thiagorufino/mcp-playground
```

Versions before 2.0 were published as `@thiagorufino/mcp-hub`.

![MCP Playground: chat with tools and charts, tool approval, models, MCP servers, Inspector and usage](assets/demo.gif)

## Features

- **MCP Inspector:** run tools directly, by form or JSON, without a model
- **You stay in control:** turn each tool on or off and choose when its calls need approval
- **Observability:** arguments, results, errors and duration of each MCP call
- **MCP servers:** connect over stdio, SSE or Streamable HTTP, with OAuth and `mcp.json` import
- **Tools, prompts and resources:** use several MCP servers in the same conversation
- **Many providers:** chat with models from 10 providers and switch models in the same conversation
- **Rich replies:** charts and tables in the answers, and file attachments
- **Usage:** tokens and time per reply, with a chart of the session
- **Backup:** export and import your configuration, with keys protected by a password
- **Diagnosis:** check the connection of models and MCP servers, step by step

## Table of Contents

- [Quick Start](#quick-start)
- [LLM Providers](#llm-providers)
- [MCP Servers](#mcp-servers)
- [Chat Playground](#chat-playground)
- [MCP Inspector](#mcp-inspector)
- [Backup](#backup)
- [Security](#security)
- [Upgrading from 1.x](#upgrading-from-1x)
- [Limitations](#limitations)
- [Architecture](#architecture)
- [Development](#development)
- [Links](#links)

## Quick Start

```bash
npx @thiagorufino/mcp-playground
```

Starts on `http://127.0.0.1:3000` by default and opens the browser with a link that carries the access token of that run (`#token=...`). If you open the address yourself, use the link printed in the terminal. If the port is already taken, the CLI picks the next free local port.

To update to the latest version:

```bash
npx @thiagorufino/mcp-playground@latest
```

```bash
# Custom port
npx @thiagorufino/mcp-playground --port 4010

# Bind explicitly to localhost without auto-opening the browser
npx @thiagorufino/mcp-playground --host localhost --port 3000 --no-open

# IPv6 loopback is also allowed
npx @thiagorufino/mcp-playground --host ::1

# Show all options
npx @thiagorufino/mcp-playground --help
```

Requires Node.js 24.15 or later.

The public CLI refuses non-local host binding. Allowed hosts: `127.0.0.1`, `localhost`, `::1`.

## LLM Providers

![Supported providers: Anthropic, Amazon Bedrock, DeepSeek, Google Gemini, Groq, Microsoft Foundry, Mistral AI, Ollama, OpenAI and xAI](assets/providers.png)

Configure any of them in the interface.

## MCP Servers

Connect to MCP servers over all three transports:

| Transport | Description |
|---|---|
| **stdio** | Local process spawned by the app |
| **SSE** | Remote server-sent events endpoint |
| **Streamable HTTP** | Modern MCP transport |

- Several servers at once; switch each server and each tool on or off
- Approval rule per tool: ask (default), always allow, or block
- Import servers from an `mcp.json` file (`mcpServers` or `servers`); they are added disabled
- MCP prompts and resources: pick one to put its text in the message box
- Connection diagnosis, step by step (connection, sign-in, handshake, lists), without running any tool
- MCP log per server: requests, responses, durations and errors, marked as chat, Inspector, manual or automatic check
- Remote MCP auth: custom headers or OAuth 2.0, with a new sign-in offered when the session expires
- OAuth discovery follows MCP protected-resource and authorization-server metadata

## Chat Playground

- Streaming responses, Markdown, code and charts
- Several model configurations, and switching model in the middle of a conversation
- Tool calls shown in the chat, each waiting for your approval unless you allowed that tool
- A default system prompt you can read and copy, plus your own
- Attachments: images, PDF, TXT, Markdown, JSON and CSV (up to 5 files of 5 MB each). PDF text is extracted for providers that do not read PDF; DeepSeek does not read images
- Dictation through the browser's speech recognition, in browsers that have it
- Token usage per reply and for the session, with a chart over time, filters by model and server, time to first token and errors
- Connection diagnosis for each model: address, key, model, streaming, tool calling and latency (it spends a few tokens)
- Light, dark or system theme
- English or Portuguese (Brazil)
- Regenerate or stop a reply, copy one answer or the whole conversation

Conversations are not saved: reloading the page starts a new one.

## MCP Inspector

Tests a server without a model and without spending tokens: connect, list tools, resources, resource templates and prompts, fill a form built from the tool's schema or edit the JSON, run, and see the raw request and response of each operation. It follows the same tool switches and approval rules as the chat.

## Backup

Export models, MCP servers, tool rules, system prompt and preferences to a JSON file, and import them after a restart. Keys and secrets are left out, unless you set a password: then they go encrypted (AES-256-GCM, key derived with scrypt). Imported servers start disabled.

## Security

Runs on loopback only. Keys and MCP secrets live in the memory of the local server, never in the browser's storage. The app writes them to disk only in a backup file that you export with a password, encrypted.

| When | Models, keys, MCP servers, approval rules |
|---|---|
| Reload the page | Kept |
| Close the tab or the browser | Kept while the server runs; open the link from the terminal again |
| Stop or restart the server | Forgotten. Set them up again |

- The local API needs the token of the run, accepts only JSON and rejects requests from other websites
- Every tool call waits for approval unless you allowed that tool; the server enforces it
- A remote MCP server that takes credentials must use HTTPS, unless it runs on this machine
- MCP `stdio` servers run with **your user's permissions**. Only add commands you trust
- Tool results, resources, prompts and attached files are untrusted content: a model can be misled by them, so check the arguments before approving
- Dictation uses the browser's speech recognition, which in Chrome and Edge may send the audio to the browser vendor's servers
- Remote images in replies load only when you click them

See [SECURITY.md](./SECURITY.md) for the full security model.

## Upgrading from 1.x

Version 2.0 is a major release. Before you update:

- Node.js 24.15 or later is required
- Models and MCP servers saved by 1.x are removed on the first start, because they held keys. Add them again
- Keys and servers are forgotten when the app stops. Use **Backup** to keep them
- Conversations are no longer saved
- Tools ask for your approval before they run

All changes are in the [CHANGELOG](./CHANGELOG.md).

## Limitations

- CLI app distributed via npm, not a library API
- First launch downloads the standalone Next.js bundle, which may take a moment
- Everything configured is forgotten when the server stops
- No conversation history
- Remote multi-user deployment is out of scope

## Architecture

![Architecture: the browser talks to a local server, which calls LLM providers and MCP servers](assets/architecture.png)

It has two parts that work together:

**Server**: A Next.js standalone server that runs locally via `npx`. It keeps keys, servers and approval rules in memory, checks each approval, and acts as the bridge between the browser and external services, spawning MCP stdio processes, connecting to remote MCP servers over SSE or Streamable HTTP, and forwarding LLM requests to the configured provider.

**Web UI**: A React app served by the local server, to configure providers and MCP servers, chat, and inspect what was sent and received.

The web UI and its API listen on `localhost` only. The server makes outbound connections to what you configure: LLM providers, remote MCP servers and their OAuth endpoints. MCP `stdio` servers run as processes on your machine and may open their own connections.

### Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router, standalone output) |
| AI | Vercel AI SDK 7, unified streaming across all providers |
| Chat UI | assistant-ui |
| MCP | @modelcontextprotocol/sdk |
| UI | Tailwind CSS 4 + Radix UI + shadcn/ui |
| Charts | assistant-ui generative UI + Recharts |
| Icons | Tabler Icons; @lobehub/icons for provider logos |

## Development

The lockfile is made with **npm 10**; npm 11 breaks the build.

```bash
npx -y npm@10 ci --legacy-peer-deps
npm run dev          # prints the link with the access token
npm test
npm run lint && npm run typecheck
npm run build:package
```

## Links

- GitHub: https://github.com/thiagorufino1/mcp-playground
- Issues: https://github.com/thiagorufino1/mcp-playground/issues
- npm: https://www.npmjs.com/package/@thiagorufino/mcp-playground

## License

Apache License 2.0. See [LICENSE](./LICENSE).
