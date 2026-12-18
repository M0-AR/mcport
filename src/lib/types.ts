export type TransportKind = "stdio" | "http";

export type SerializedServer = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  transport: TransportKind;
  command: string | null;
  args: string[];
  url: string | null;
  envKeys: string[];
  headerKeys: string[];
  oauthClientId: string | null;
  oauthScopes: string | null;
  hasOAuthSecret: boolean;
  oauthConnected: boolean;
  notes: string | null;
  customInstructions: string | null;
  enabled: boolean;
  lastError: string | null;
  lastDiscoveredAt: number | null;
  createdAt: number;
  updatedAt: number;
  toolCount: number;
  enabledToolCount: number;
  changedToolCount: number;
};

export type PrimitiveKind = "resource" | "resource_template" | "prompt";

export type SerializedPrimitive = {
  id: string;
  serverId: string;
  kind: PrimitiveKind;
  name: string;
  description: string | null;
  payload: unknown;
  updatedAt: number;
};

export type SerializedTool = {
  id: string;
  serverId: string;
  name: string;
  description: string | null;
  inputSchema: unknown;
  annotations: unknown;
  enabled: boolean;
  changed: boolean;
  createdAt: number;
  updatedAt: number;
};

export type SerializedApiKey = {
  id: string;
  label: string;
  prefix: string;
  last4: string;
  createdAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
};

export type LogEntry = {
  id: number;
  hubId: string | null;
  level: string;
  source: string;
  serverId: string | null;
  toolName: string | null;
  event: string;
  message: string | null;
  meta: unknown;
  durationMs: number | null;
  createdAt: number;
};

export type DiscoveryResult = {
  ok: boolean;
  tools: number;
  added: number;
  changed: number;
  removed: number;
  resources: number;
  resourceTemplates: number;
  prompts: number;
  error?: string;
};

export type PlaygroundTool = {
  id: string;
  name: string;
  exposedName: string;
  description: string | null;
  inputSchema: unknown;
  enabled: boolean;
  changed: boolean;
  serverId: string;
  serverName: string;
  serverSlug: string;
  serverEnabled: boolean;
};

export type ToolResultContent = {
  type?: string;
  text?: string;
  [key: string]: unknown;
};

export type ToolCallResult = {
  content?: ToolResultContent[];
  structuredContent?: unknown;
  isError?: boolean;
  [key: string]: unknown;
};
