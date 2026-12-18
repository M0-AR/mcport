import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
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
import { getConfig } from "./config";
import { decryptJson } from "./crypto";
import { materializeServerFiles } from "./files";
import { DbOAuthProvider } from "./oauth";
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
    const origin = getConfig().appUrl.replace(/\/+$/, "");
    const transport = new StreamableHTTPClientTransport(new URL(server.url), {
      requestInit: { headers },
      authProvider: new DbOAuthProvider(server.hubId, server.id, origin),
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
  const env = {
    ...getDefaultEnvironment(),
    ...parseRecord(server.envEnc),
    ...materializeServerFiles(server),
  };
  const spawn = buildStdioSpawn({
    command: server.command,
    args,
    env,
    hubId: server.hubId,
    serverId: server.id,
    mountDir: path.join(getConfig().dataDir, "run", server.id),
  });
  const transport = new StdioClientTransport({
    command: spawn.command,
    args: spawn.args,
    env: spawn.env,
    stderr: "pipe",
    cwd: spawn.sandboxed
      ? undefined
      : process.env.MCPORT_SERVERS_CWD || undefined,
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

export type UpstreamCatalog = {
  tools: Tool[];
  resources: unknown[];
  resourceTemplates: unknown[];
  prompts: unknown[];
};

async function optionalList<T>(
  operation: () => Promise<T>,
  label: string,
  fallback: T,
): Promise<T> {
  try {
    return await withTimeout(operation(), CONNECT_TIMEOUT_MS, label);
  } catch {
    return fallback;
  }
}

export async function listUpstreamCatalog(
  server: ServerRow,
): Promise<UpstreamCatalog> {
  await evictUpstream(server.id);
  const client = await getUpstream(server);
  try {
    const [tools, resources, resourceTemplates, prompts] = await Promise.all([
      withTimeout(client.listTools(), CONNECT_TIMEOUT_MS, "Listing tools"),
      optionalList(
        async () => (await client.listResources()).resources,
        "Listing resources",
        [],
      ),
      optionalList(
        async () => (await client.listResourceTemplates()).resourceTemplates,
        "Listing resource templates",
        [],
      ),
      optionalList(
        async () => (await client.listPrompts()).prompts,
        "Listing prompts",
        [],
      ),
    ]);
    return {
      tools: tools.tools,
      resources,
      resourceTemplates,
      prompts,
    };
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

export type ProbeResult = {
  ok: boolean;
  tools: number;
  error?: string;
};

const PROBE_TIMEOUT_MS = 20_000;

const IMAGE_BY_COMMAND: Record<string, string> = {
  python: "python:3.12-slim",
  python3: "python:3.12-slim",
  pip: "python:3.12-slim",
  pip3: "python:3.12-slim",
  uv: "ghcr.io/astral-sh/uv:python3.12-bookworm-slim",
  uvx: "ghcr.io/astral-sh/uv:python3.12-bookworm-slim",
};

let dockerProbe: boolean | null = null;

function dockerAvailable(): boolean {
  if (dockerProbe !== null) return dockerProbe;
  try {
    const result = spawnSync("docker", ["info", "--format", "{{.ServerVersion}}"], {
      timeout: 4000,
      stdio: "ignore",
    });
    dockerProbe = result.status === 0;
  } catch {
    dockerProbe = false;
  }
  return dockerProbe;
}

function dockerSandboxEnabled(): boolean {
  const mode = (process.env.MCPORT_STDIO_SANDBOX || "auto").trim().toLowerCase();
  if (["off", "direct", "false", "0"].includes(mode)) return false;
  if (["docker", "required", "on", "true", "1"].includes(mode)) return true;
  return dockerAvailable();
}

function runtimeImage(command: string): string {
  const override = (process.env.MCPORT_RUNTIME_IMAGE || "").trim();
  if (override) return override;
  return IMAGE_BY_COMMAND[path.basename(command).toLowerCase()] ?? "node:22-alpine";
}

function runtimeNetwork(): string {
  const value = (process.env.MCPORT_RUNTIME_NETWORK || "bridge").trim();
  return /^[a-zA-Z0-9_.-]+$/.test(value) ? value : "bridge";
}

function runtimeMounts(): string[] {
  return (process.env.MCPORT_RUNTIME_MOUNTS || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const parts = entry.split(":");
      if (parts.length === 1) return `${parts[0]}:${parts[0]}:ro`;
      if (parts.length === 2) return `${parts[0]}:${parts[1]}:ro`;
      return `${parts[0]}:${parts[1]}:${parts[2] === "rw" ? "rw" : "ro"}`;
    });
}

const HOST_ENV_KEYS = new Set(["PATH", "HOME", "USER", "LOGNAME", "SHELL", "TERM"]);

type StdioSpawn = {
  command: string;
  args: string[];
  env: Record<string, string>;
  sandboxed: boolean;
};

function buildStdioSpawn(input: {
  command: string;
  args: string[];
  env: Record<string, string>;
  hubId?: string;
  serverId?: string;
  mountDir?: string;
}): StdioSpawn {
  if (!dockerSandboxEnabled()) {
    return {
      command: input.command,
      args: input.args,
      env: input.env,
      sandboxed: false,
    };
  }
  const containerEnv: Record<string, string> = {};
  const envKeys: string[] = [];
  for (const [key, value] of Object.entries(input.env)) {
    if (HOST_ENV_KEYS.has(key)) continue;
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    containerEnv[key] = value;
    envKeys.push(key);
  }
  const uid = typeof process.getuid === "function" ? process.getuid() : 1000;
  const gid = typeof process.getgid === "function" ? process.getgid() : 1000;
  const args = [
    "run",
    "--rm",
    "-i",
    "--init",
    "--label",
    "mcport.sandbox=stdio",
    ...(input.hubId ? ["--label", `mcport.hub=${input.hubId}`] : []),
    ...(input.serverId ? ["--label", `mcport.server=${input.serverId}`] : []),
    "--cap-drop",
    "ALL",
    "--security-opt",
    "no-new-privileges",
    "--pids-limit",
    "256",
    "--memory",
    "1g",
    "--cpus",
    "1",
    "--read-only",
    "--tmpfs",
    "/tmp:rw,nosuid,size=128m",
    "--network",
    runtimeNetwork(),
    "--user",
    `${uid}:${gid}`,
    "--workdir",
    "/tmp",
    "-e",
    "HOME=/tmp",
    "-e",
    "npm_config_cache=/tmp/.npm",
  ];
  for (const key of envKeys) args.push("-e", key);
  if (input.mountDir && fs.existsSync(input.mountDir)) {
    args.push("-v", `${input.mountDir}:${input.mountDir}:ro`);
  }
  for (const mount of runtimeMounts()) args.push("-v", mount);
  args.push(runtimeImage(input.command), input.command, ...input.args);
  return {
    command: "docker",
    args,
    env: {
      PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
      HOME: process.env.HOME ?? "/tmp",
      ...(process.env.DOCKER_HOST ? { DOCKER_HOST: process.env.DOCKER_HOST } : {}),
      ...(process.env.DOCKER_CONFIG
        ? { DOCKER_CONFIG: process.env.DOCKER_CONFIG }
        : {}),
      ...containerEnv,
    },
    sandboxed: true,
  };
}

export async function probeServer(input: {
  transport: "stdio" | "http";
  command?: string;
  args?: string[];
  url?: string;
  env?: Record<string, string>;
  headers?: Record<string, string>;
}): Promise<ProbeResult> {
  const client = new Client({ name: "mcport", version: "0.1.0" });

  if (input.transport === "http") {
    if (!input.url) return { ok: false, tools: 0, error: "URL is required" };
    let target: URL;
    try {
      target = new URL(input.url);
    } catch {
      return { ok: false, tools: 0, error: "URL must be a valid http(s) URL" };
    }
    if (target.protocol !== "http:" && target.protocol !== "https:") {
      return { ok: false, tools: 0, error: "URL must be a valid http(s) URL" };
    }
    const transport = new StreamableHTTPClientTransport(target, {
      requestInit: { headers: input.headers ?? {} },
    });
    try {
      await withTimeout(
        client.connect(transport),
        PROBE_TIMEOUT_MS,
        "Connecting to MCP server",
      );
      const tools = await withTimeout(
        client.listTools(),
        PROBE_TIMEOUT_MS,
        "Listing tools",
      );
      return { ok: true, tools: tools.tools.length };
    } catch (error) {
      return { ok: false, tools: 0, error: cleanError(error) };
    } finally {
      await closeTransport(transport);
    }
  }

  if (!input.command) {
    return { ok: false, tools: 0, error: "Command is required" };
  }
  const spawn = buildStdioSpawn({
    command: input.command,
    args: input.args ?? [],
    env: { ...getDefaultEnvironment(), ...(input.env ?? {}) },
  });
  const transport = new StdioClientTransport({
    command: spawn.command,
    args: spawn.args,
    env: spawn.env,
    stderr: "pipe",
    cwd: spawn.sandboxed
      ? undefined
      : process.env.MCPORT_SERVERS_CWD || undefined,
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
      PROBE_TIMEOUT_MS,
      `Starting ${input.command}`,
    );
    const tools = await withTimeout(
      client.listTools(),
      PROBE_TIMEOUT_MS,
      "Listing tools",
    );
    return { ok: true, tools: tools.tools.length };
  } catch (error) {
    const tail = stderrTail.trim();
    const base = cleanError(error);
    return {
      ok: false,
      tools: 0,
      error: tail ? `${base} (stderr: ${tail.slice(-600)})` : base,
    };
  } finally {
    await closeTransport(transport);
  }
}
