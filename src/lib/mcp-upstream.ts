import {
  Client,
  StreamableHTTPClientTransport,
  type CallToolResult,
  type Tool,
} from "@modelcontextprotocol/client";
import {
  StdioClientTransport,
  getDefaultEnvironment,
} from "@modelcontextprotocol/client/stdio";
import { decryptJson } from "./crypto";
import type { ServerRow } from "./db";

type CachedUpstream = {
  key: string;
  client: Client;
  close: () => Promise<void>;
};

const store = globalThis as unknown as {
  __mcportUpstreams?: Map<string, CachedUpstream>;
};

const CONNECT_TIMEOUT_MS = Number(
  process.env.MCPORT_CONNECT_TIMEOUT_MS || 90_000,
);
const CALL_TIMEOUT_MS = Number(process.env.MCPORT_CALL_TIMEOUT_MS || 120_000);

function cache(): Map<string, CachedUpstream> {
  if (!store.__mcportUpstreams) store.__mcportUpstreams = new Map();
  return store.__mcportUpstreams;
}

function cacheKey(server: ServerRow): string {
  return `${server.updatedAt}:${server.transport}:${server.command ?? ""}:${server.argsJson}:${server.url ?? ""}`;
}

export function cleanError(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  return String(error);
}

function parseRecord(payload: string | null): Record<string, string> {
  const value = decryptJson<Record<string, string>>(payload, {});
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value ?? {})) {
    out[key] = String(entry);
  }
  return out;
}

async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`)),
      ms,
    );
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function closeTransport(transport: {
  close: () => Promise<void>;
}): Promise<void> {
  try {
    await Promise.race([
      transport.close(),
      new Promise((resolve) => setTimeout(resolve, 2000)),
    ]);
  } catch {
    return;
  }
}

async function createUpstream(server: ServerRow): Promise<CachedUpstream> {
  const client = new Client({ name: "mcport", version: "0.1.0" });

  if (server.transport === "http") {
    if (!server.url) throw new Error("HTTP server has no URL configured");
    const headers = parseRecord(server.headersEnc);
    const transport = new StreamableHTTPClientTransport(new URL(server.url), {
      requestInit: { headers },
    });
    try {
      await withTimeout(
        client.connect(transport),
        CONNECT_TIMEOUT_MS,
        "Connecting to MCP server",
      );
    } catch (error) {
      await closeTransport(transport);
      throw error;
    }
    return {
      key: cacheKey(server),
      client,
      close: () => closeTransport(transport),
    };
  }

  if (!server.command) throw new Error("stdio server has no command configured");
  let args: string[] = [];
  try {
    const parsed = JSON.parse(server.argsJson || "[]");
    if (Array.isArray(parsed)) args = parsed.map(String);
  } catch {
    args = [];
  }
  const env = { ...getDefaultEnvironment(), ...parseRecord(server.envEnc) };
  const transport = new StdioClientTransport({
    command: server.command,
    args,
    env,
    stderr: "pipe",
    cwd: process.env.MCPORT_SERVERS_CWD || undefined,
  });
  let stderrTail = "";
  const stderrStream = transport.stderr;
  if (stderrStream) {
    stderrStream.on("data", (chunk: Buffer | string) => {
      stderrTail = (stderrTail + chunk.toString()).slice(-4000);
    });
  }
  try {
    await withTimeout(
      client.connect(transport),
      CONNECT_TIMEOUT_MS,
      `Starting ${server.command}`,
    );
  } catch (error) {
    await closeTransport(transport);
    const tail = stderrTail.trim();
    const base = cleanError(error);
    throw new Error(
      tail ? `${base} (stderr: ${tail.slice(-600)})` : base,
    );
  }
  return {
    key: cacheKey(server),
    client,
    close: () => closeTransport(transport),
  };
}

export async function getUpstream(server: ServerRow): Promise<Client> {
  const map = cache();
  const existing = map.get(server.id);
  if (existing && existing.key === cacheKey(server)) return existing.client;
  if (existing) {
    map.delete(server.id);
    await existing.close();
  }
  const entry = await createUpstream(server);
  map.set(server.id, entry);
  return entry.client;
}

export async function evictUpstream(serverId: string): Promise<void> {
  const map = cache();
  const existing = map.get(serverId);
  if (!existing) return;
  map.delete(serverId);
  await existing.close();
}

export async function listUpstreamTools(server: ServerRow): Promise<Tool[]> {
  await evictUpstream(server.id);
  const client = await getUpstream(server);
  try {
    const result = await withTimeout(
      client.listTools(),
      CONNECT_TIMEOUT_MS,
      "Listing tools",
    );
    return result.tools;
  } catch (error) {
    await evictUpstream(server.id);
    throw error;
  }
}

export async function callUpstreamTool(
  server: ServerRow,
  toolName: string,
  args: Record<string, unknown>,
): Promise<CallToolResult> {
  const client = await getUpstream(server);
  try {
    return await withTimeout(
      client.callTool({ name: toolName, arguments: args }),
      CALL_TIMEOUT_MS,
      "Tool call",
    );
  } catch (error) {
    void evictUpstream(server.id);
    throw error;
  }
}
