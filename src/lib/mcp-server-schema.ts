import { z } from "zod";

/** A server as the browser form or a backup file sends it. Secrets left untouched arrive masked. */
export const McpServerSchema = z
  .object({
    authMode: z.enum(["none", "oauth"]).optional().default("none"),
    args: z.array(z.string().max(2000)).max(100).optional().default([]),
    command: z.string().trim().max(500).optional(),
    description: z.string().trim().max(500).optional(),
    enabled: z.boolean().optional().default(true),
    env: z.record(z.string(), z.string().max(8000)).optional().default({}),
    headers: z.record(z.string(), z.string().max(8000)).optional().default({}),
    id: z.string().regex(/^[\w-]{1,80}$/),
    name: z.string().trim().min(1, "MCP server name is required.").max(120),
    oauth: z
      .object({ clientId: z.string().trim().optional(), clientName: z.string().trim().optional(), scope: z.string().trim().optional() })
      .optional(),
    transport: z.enum(["stdio", "sse", "streamable-http"]),
    url: z.string().trim().max(2000).optional(),
  })
  .refine((data) => data.transport !== "stdio" || Boolean(data.command), { message: "stdio transport requires a command.", path: ["command"] })
  .refine((data) => data.transport === "stdio" || Boolean(data.url), { message: "Remote transport requires a URL.", path: ["url"] });
