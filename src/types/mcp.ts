export type McpTransport = "stdio" | "sse" | "streamable-http";

export type McpConnectionStatus = "pending" | "connected" | "error";

export type McpAuthMode = "none" | "oauth";

export type McpOAuthConfig = {
  accessToken?: string;
  authorizationServerUrl?: string;
  clientId?: string;
  clientName?: string;
  clientSecret?: string;
  expiresAt?: string;
  /** When the person last signed in. A renewed token keeps it; another sign-in changes it. */
  grantedAt?: number;
  refreshToken?: string;
  redirectUri?: string;
  /** What the token was asked for (RFC 8707), sent again when it is renewed. */
  resource?: string;
  resourceUrl?: string;
  scope?: string;
  tokenEndpoint?: string;
  tokenType?: string;
};

export type McpDiscoveredTool = {
  name: string;
  description?: string;
  readOnly?: boolean;
  isDestructive?: boolean;
  outputSchema?: unknown;
  inputSchema?: {
    type: "object";
    properties?: Record<string, object>;
    required?: string[];
  };
};

export type McpDiscoveredPrompt = {
  name: string;
  description?: string;
  arguments?: { name: string; description?: string; required?: boolean }[];
};

export type McpDiscoveredResource = {
  uri: string;
  name: string;
  description?: string;
};

export type McpServerConfig = {
  id: string;
  name: string;
  enabled: boolean;
  description?: string;
  authMode?: McpAuthMode;
  transport: McpTransport;
  command?: string;
  args: string[];
  url?: string;
  env: Record<string, string>;
  headers?: Record<string, string>;
  oauth?: McpOAuthConfig;
  tools: McpDiscoveredTool[];
  prompts?: McpDiscoveredPrompt[];
  resources?: McpDiscoveredResource[];
  connectionStatus: McpConnectionStatus;
  errorMessage?: string;
  /** The authorization was refused and could not be renewed: the user has to sign in again. */
  needsAuth?: boolean;
  lastCheckedAt?: string;
};

export type McpInspectResponse = {
  server: McpServerConfig;
};
