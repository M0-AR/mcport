import fs from "node:fs";
import path from "node:path";
import {
  request as playwrightRequest,
  type APIRequestContext,
  type APIResponse,
  type Page,
} from "@playwright/test";

export const BASE_URL = process.env.E2E_BASE_URL || "http://localhost:3520";
export const ANTHROPIC_MOCK = "http://127.0.0.1:3521";
export const OAUTH_MOCK = "http://localhost:3522";
export const HTTP_MCP_URL = "http://localhost:3523/mcp";
export const FIXTURE_STDIO = path.join(
  process.cwd(),
  "tests",
  "fixtures",
  "stdio-server.mjs",
);
export const DEMO_PASSWORD = "DemoPass!2026";

export type SeedUser = { id: string; name: string; email: string; password: string };
export type SeedHub = { id: string; userId: string; name: string; createdAt: number };
export type SeedApiKey = {
  id: string;
  hubId: string;
  label: string;
  key: string;
  revoked: boolean;
};
export type SeedShare = {
  id: string;
  hubId: string;
  serverId: string | null;
  token: string;
  url: string;
  revoked: boolean;
};
export type SeedInvite = {
  id: string;
  hubId: string;
  email: string;
  role: string;
  token: string;
  url: string;
  expiresAt: string;
  accepted: boolean;
};
export type SeedSummary = {
  anchor: string;
  dataDir: string;
  password: string;
  users: SeedUser[];
  hubs: SeedHub[];
  members: { hubId: string; userId: string; role: string }[];
  apiKeys: SeedApiKey[];
  shares: SeedShare[];
  invites: SeedInvite[];
  counts: Record<string, number>;
};

let cachedSeed: SeedSummary | null = null;

export function seed(): SeedSummary {
  if (!cachedSeed) {
    const file = path.join(process.cwd(), ".e2e-data", "seed-summary.json");
    cachedSeed = JSON.parse(fs.readFileSync(file, "utf8")) as SeedSummary;
  }
  return cachedSeed;
}

export function demoKey(id: string): string {
  const key = seed().apiKeys.find((item) => item.id === id);
  if (!key) throw new Error(`Unknown demo API key: ${id}`);
  return key.key;
}

export const ACME_HUB = "demo-hub-acme";
export const SANDBOX_HUB = "demo-hub-sandbox";
export const OUTSIDER_HUB = "demo-hub-outsider";

export const OWNER = "owner@demo.mcport.dev";
export const ADMIN = "admin@demo.mcport.dev";
export const MEMBER = "member@demo.mcport.dev";
export const ANALYST = "analyst@demo.mcport.dev";
export const OUTSIDER = "outsider@demo.mcport.dev";

let counter = 0;

export function unique(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

export async function newSession(
  email: string = OWNER,
  password: string = DEMO_PASSWORD,
): Promise<APIRequestContext> {
  const context = await playwrightRequest.newContext({ baseURL: BASE_URL });
  const response = await context.post("/api/auth/sign-in/email", {
    data: { email, password },
  });
  if (!response.ok()) {
    const body = await response.text();
    await context.dispose();
    throw new Error(`Sign-in failed for ${email}: ${response.status()} ${body}`);
  }
  return context;
}

export async function signUpUser(
  email: string,
  name: string,
  password = "Passw0rd!e2e",
): Promise<APIRequestContext> {
  const context = await playwrightRequest.newContext({ baseURL: BASE_URL });
  const response = await context.post("/api/auth/sign-up/email", {
    data: { email, name, password },
  });
  if (!response.ok()) {
    const body = await response.text();
    await context.dispose();
    throw new Error(`Sign-up failed for ${email}: ${response.status()} ${body}`);
  }
  return context;
}

export async function signInPage(
  page: Page,
  email: string = OWNER,
  password: string = DEMO_PASSWORD,
): Promise<void> {
  const response = await page.request.post("/api/auth/sign-in/email", {
    data: { email, password },
    headers: { origin: BASE_URL },
  });
  if (!response.ok()) {
    throw new Error(
      `Page sign-in failed for ${email}: ${response.status()} ${await response.text()}`,
    );
  }
}

export async function switchHub(
  context: APIRequestContext,
  hubId: string,
): Promise<void> {
  const response = await context.put("/api/hubs", { data: { hubId } });
  if (!response.ok()) {
    throw new Error(`Hub switch failed: ${response.status()} ${await response.text()}`);
  }
}

export async function jsonOf<T = Record<string, unknown>>(
  response: APIResponse,
): Promise<T> {
  const text = await response.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Expected JSON (${response.status()}): ${text.slice(0, 500)}`);
  }
}

export type RpcResponse = {
  status: number;
  headers: Record<string, string>;
  body: unknown;
  raw: string;
};

export function parseRpcBody(raw: string, contentType: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (contentType.includes("text/event-stream")) {
    const messages: unknown[] = [];
    for (const block of trimmed.split(/\n\n+/)) {
      const dataLines = block
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim());
      if (dataLines.length === 0) continue;
      const payload = dataLines.join("\n");
      try {
        messages.push(JSON.parse(payload));
      } catch {
        messages.push(payload);
      }
    }
    return messages.length === 1 ? messages[0] : messages;
  }
  return JSON.parse(trimmed);
}

export async function gatewayRequest(
  context: APIRequestContext,
  options: {
    apiKey?: string;
    body?: unknown;
    rawBody?: string;
    headers?: Record<string, string>;
  },
): Promise<RpcResponse> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    ...(options.apiKey ? { authorization: `Bearer ${options.apiKey}` } : {}),
    ...(options.headers ?? {}),
  };
  const response = await context.fetch("/api/mcp", {
    method: "POST",
    headers,
    data: options.rawBody ?? JSON.stringify(options.body ?? {}),
  });
  const raw = await response.text();
  const responseHeaders: Record<string, string> = {};
  for (const [key, value] of Object.entries(response.headers())) {
    responseHeaders[key.toLowerCase()] = value;
  }
  return {
    status: response.status(),
    headers: responseHeaders,
    body: parseRpcBody(raw, responseHeaders["content-type"] ?? ""),
    raw,
  };
}

export class McpTestClient {
  private nextId = 1;
  private sessionId: string | null = null;

  constructor(
    private readonly context: APIRequestContext,
    private readonly apiKey: string,
  ) {}

  async request(method: string, params?: Record<string, unknown>): Promise<unknown> {
    const id = this.nextId;
    this.nextId += 1;
    const headers: Record<string, string> = {};
    if (this.sessionId) headers["mcp-session-id"] = this.sessionId;
    const result = await gatewayRequest(this.context, {
      apiKey: this.apiKey,
      headers,
      body: { jsonrpc: "2.0", id, method, params: params ?? {} },
    });
    const sessionId = result.headers["mcp-session-id"];
    if (sessionId) this.sessionId = sessionId;
    if (result.status >= 400) {
      throw new Error(`MCP ${method} failed: ${result.status} ${result.raw.slice(0, 400)}`);
    }
    const messages = Array.isArray(result.body) ? result.body : [result.body];
    const match = messages.find(
      (message): message is { id: number; result?: unknown; error?: unknown } =>
        Boolean(message) &&
        typeof message === "object" &&
        "id" in (message as Record<string, unknown>) &&
        (message as { id: unknown }).id === id,
    );
    if (!match) {
      throw new Error(`MCP ${method} returned no matching response: ${result.raw.slice(0, 400)}`);
    }
    if (match.error) {
      throw new Error(`MCP ${method} error: ${JSON.stringify(match.error)}`);
    }
    return match.result;
  }

  async initialize(): Promise<Record<string, unknown>> {
    const result = (await this.request("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "mcport-e2e", version: "1.0.0" },
    })) as Record<string, unknown>;
    await this.notify("notifications/initialized");
    return result;
  }

  async notify(method: string, params?: Record<string, unknown>): Promise<void> {
    const headers: Record<string, string> = {};
    if (this.sessionId) headers["mcp-session-id"] = this.sessionId;
    await gatewayRequest(this.context, {
      apiKey: this.apiKey,
      headers,
      body: { jsonrpc: "2.0", method, params: params ?? {} },
    });
  }

  async listTools(): Promise<
    { name: string; description?: string; inputSchema?: Record<string, unknown> }[]
  > {
    const result = (await this.request("tools/list")) as {
      tools?: { name: string; description?: string; inputSchema?: Record<string, unknown> }[];
    };
    return result.tools ?? [];
  }

  async callTool(
    name: string,
    args: Record<string, unknown>,
  ): Promise<{ content?: { type: string; text?: string }[]; isError?: boolean }> {
    return (await this.request("tools/call", {
      name,
      arguments: args,
    })) as { content?: { type: string; text?: string }[]; isError?: boolean };
  }
}

export function firstText(
  result: { content?: { type: string; text?: string }[] },
): string {
  return (result.content ?? [])
    .filter((block) => block.type === "text")
    .map((block) => block.text ?? "")
    .join("\n");
}

export function sseEvents(raw: string): unknown[] {
  const events: unknown[] = [];
  for (const block of raw.trim().split(/\n\n+/)) {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .join("\n");
    if (data) events.push(JSON.parse(data));
  }
  return events;
}
