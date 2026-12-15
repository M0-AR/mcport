import { decryptJson, encryptJson, randomId } from "./crypto";
import { getDb, type ServerRow, type ToolRow, type TransportKind } from "./db";
import { InputError, NotFoundError } from "./errors";
import { logEvent } from "./logs";
import { evictUpstream } from "./mcp-upstream";

export type ServerWithCounts = ServerRow & {
  toolCount: number;
  enabledToolCount: number;
  changedToolCount: number;
};

export type SerializedServer = {
  id: string;
  name: string;
  slug: string;
  transport: TransportKind;
  command: string | null;
  args: string[];
  url: string | null;
  envKeys: string[];
  headerKeys: string[];
  enabled: boolean;
  lastError: string | null;
  lastDiscoveredAt: number | null;
  createdAt: number;
  updatedAt: number;
  toolCount: number;
  enabledToolCount: number;
  changedToolCount: number;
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

const SERVER_SELECT = `
  SELECT s.*,
    (SELECT COUNT(*) FROM server_tools t WHERE t.serverId = s.id) AS toolCount,
    (SELECT COUNT(*) FROM server_tools t WHERE t.serverId = s.id AND t.enabled = 1) AS enabledToolCount,
    (SELECT COUNT(*) FROM server_tools t WHERE t.serverId = s.id AND t.changed = 1) AS changedToolCount
  FROM servers s
`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeName(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new InputError("Name is required");
  }
  const name = value.trim();
  if (name.length > 80) throw new InputError("Name must be 80 characters or fewer");
  return name;
}

function normalizeCommand(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new InputError("Command is required for stdio servers");
  }
  return value.trim();
}

function normalizeArgs(value: unknown): string[] {
  if (value === undefined || value === null || value === "") return [];
  if (typeof value === "string") {
    return value.split(/\s+/).map((part) => part.trim()).filter(Boolean);
  }
  if (!Array.isArray(value)) {
    throw new InputError("Arguments must be an array of strings");
  }
  return value.map((entry) => {
    if (typeof entry !== "string") {
      throw new InputError("Arguments must be an array of strings");
    }
    return entry;
  });
}

function normalizeUrl(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new InputError("URL is required for HTTP servers");
  }
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw new InputError("URL must be a valid http(s) URL");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new InputError("URL must be a valid http(s) URL");
  }
  return parsed.toString();
}

function normalizeRecord(
  value: unknown,
  label: string,
  keyPattern?: RegExp,
): Record<string, string> {
  if (value === undefined || value === null) return {};
  if (!isRecord(value)) {
    throw new InputError(`${label} must be an object of string values`);
  }
  const out: Record<string, string> = {};
  for (const [rawKey, rawValue] of Object.entries(value)) {
    const key = rawKey.trim();
    if (!key) continue;
    if (keyPattern && !keyPattern.test(key)) {
      throw new InputError(`Invalid ${label} key: ${key}`);
    }
    if (typeof rawValue !== "string" && typeof rawValue !== "number" && typeof rawValue !== "boolean") {
      throw new InputError(`${label} values must be strings`);
    }
    out[key] = String(rawValue);
  }
  return out;
}

function normalizeTransport(value: unknown): TransportKind {
  if (value === undefined || value === null || value === "") {
    return "stdio";
  }
  if (value === "stdio" || value === "http") return value;
  throw new InputError('Transport must be "stdio" or "http"');
}

function normalizeEnabled(value: unknown, fallback: number): number {
  if (value === undefined) return fallback;
  return value ? 1 : 0;
}

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return base || "server";
}

function uniqueSlug(hubId: string, name: string): string {
  const db = getDb();
  const base = slugify(name);
  for (let index = 1; index < 1000; index += 1) {
    const candidate = index === 1 ? base : `${base}-${index}`;
    const exists = db
      .prepare("SELECT 1 FROM servers WHERE hubId = ? AND slug = ?")
      .get(hubId, candidate);
    if (!exists) return candidate;
  }
  return `${base}-${Date.now()}`;
}

function recordKeys(payload: string | null): string[] {
  try {
    return Object.keys(decryptJson<Record<string, string>>(payload, {})).sort();
  } catch {
    return [];
  }
}

function parseArgs(argsJson: string): string[] {
  try {
    const parsed = JSON.parse(argsJson || "[]");
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function serializeServer(row: ServerWithCounts): SerializedServer {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    transport: row.transport,
    command: row.command,
    args: parseArgs(row.argsJson),
    url: row.url,
    envKeys: recordKeys(row.envEnc),
    headerKeys: recordKeys(row.headersEnc),
    enabled: Boolean(row.enabled),
    lastError: row.lastError,
    lastDiscoveredAt: row.lastDiscoveredAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    toolCount: row.toolCount,
    enabledToolCount: row.enabledToolCount,
    changedToolCount: row.changedToolCount,
  };
}

export function serializeTool(row: ToolRow): SerializedTool {
  let inputSchema: unknown = { type: "object", additionalProperties: true };
  if (row.inputSchemaJson) {
    try {
      inputSchema = JSON.parse(row.inputSchemaJson);
    } catch {
      inputSchema = { type: "object", additionalProperties: true };
    }
  }
  let annotations: unknown = null;
  if (row.annotationsJson) {
    try {
      annotations = JSON.parse(row.annotationsJson);
    } catch {
      annotations = null;
    }
  }
  return {
    id: row.id,
    serverId: row.serverId,
    name: row.name,
    description: row.description,
    inputSchema,
    annotations,
    enabled: Boolean(row.enabled),
    changed: Boolean(row.changed),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function getServerWithCounts(
  hubId: string,
  id: string,
): ServerWithCounts | undefined {
  return getDb()
    .prepare(`${SERVER_SELECT} WHERE s.hubId = ? AND s.id = ?`)
    .get(hubId, id) as ServerWithCounts | undefined;
}

export function listServersWithCounts(hubId: string): ServerWithCounts[] {
  return getDb()
    .prepare(`${SERVER_SELECT} WHERE s.hubId = ? ORDER BY s.createdAt ASC`)
    .all(hubId) as ServerWithCounts[];
}

export function listToolsForServer(serverId: string): ToolRow[] {
  return getDb()
    .prepare("SELECT * FROM server_tools WHERE serverId = ? ORDER BY name COLLATE NOCASE ASC")
    .all(serverId) as ToolRow[];
}

export function getServerRow(hubId: string, id: string): ServerRow {
  const row = getDb()
    .prepare("SELECT * FROM servers WHERE hubId = ? AND id = ?")
    .get(hubId, id) as ServerRow | undefined;
  if (!row) throw new NotFoundError("Server not found");
  return row;
}

export function getToolForHub(hubId: string, toolId: string): {
  tool: ToolRow;
  server: ServerRow;
} {
  const row = getDb()
    .prepare(
      `SELECT t.id AS toolId FROM server_tools t
       JOIN servers s ON s.id = t.serverId
       WHERE t.id = ? AND s.hubId = ?`,
    )
    .get(toolId, hubId) as { toolId: string } | undefined;
  if (!row) throw new NotFoundError("Tool not found");
  const tool = getDb()
    .prepare("SELECT * FROM server_tools WHERE id = ?")
    .get(toolId) as ToolRow;
  const server = getDb()
    .prepare("SELECT * FROM servers WHERE id = ?")
    .get(tool.serverId) as ServerRow;
  return { tool, server };
}

export async function createServer(
  hubId: string,
  input: Record<string, unknown>,
): Promise<ServerWithCounts> {
  const name = normalizeName(input.name);
  const transport = normalizeTransport(input.transport);
  const env = normalizeRecord(
    input.env,
    "Environment variables",
    /^[A-Za-z_][A-Za-z0-9_]*$/,
  );
  const headers = normalizeRecord(input.headers, "Headers");

  let command: string | null = null;
  let argsJson = "[]";
  let url: string | null = null;

  if (transport === "stdio") {
    command = normalizeCommand(input.command);
    argsJson = JSON.stringify(normalizeArgs(input.args));
    if (Object.keys(headers).length > 0) {
      throw new InputError("Headers only apply to HTTP servers");
    }
  } else {
    url = normalizeUrl(input.url);
    if (Object.keys(env).length > 0) {
      throw new InputError("Environment variables only apply to stdio servers");
    }
  }

  const now = Date.now();
  const row: ServerRow = {
    id: randomId(),
    hubId,
    name,
    slug: uniqueSlug(hubId, name),
    transport,
    command,
    argsJson,
    url,
    envEnc: Object.keys(env).length ? encryptJson(env) : null,
    headersEnc: transport === "http" && Object.keys(headers).length ? encryptJson(headers) : null,
    enabled: 1,
    lastError: null,
    lastDiscoveredAt: null,
    createdAt: now,
    updatedAt: now,
  };

  getDb()
    .prepare(
      `INSERT INTO servers (id, hubId, name, slug, transport, command, argsJson, url, envEnc, headersEnc, enabled, lastError, lastDiscoveredAt, createdAt, updatedAt)
       VALUES (@id, @hubId, @name, @slug, @transport, @command, @argsJson, @url, @envEnc, @headersEnc, @enabled, @lastError, @lastDiscoveredAt, @createdAt, @updatedAt)`,
    )
    .run(row);

  logEvent({
    hubId,
    source: "server",
    serverId: row.id,
    event: "server_added",
    message: `Added server "${row.name}" (${row.transport})`,
  });

  return getServerWithCounts(hubId, row.id)!;
}

export async function updateServer(
  hubId: string,
  id: string,
  input: Record<string, unknown>,
): Promise<ServerWithCounts> {
  const existing = getServerRow(hubId, id);

  const name = input.name !== undefined ? normalizeName(input.name) : existing.name;
  const enabled = normalizeEnabled(input.enabled, existing.enabled);

  let command = existing.command;
  let argsJson = existing.argsJson;
  let url = existing.url;
  let envEnc = existing.envEnc;
  let headersEnc = existing.headersEnc;

  if (existing.transport === "stdio") {
    if (input.command !== undefined) command = normalizeCommand(input.command);
    if (input.args !== undefined) argsJson = JSON.stringify(normalizeArgs(input.args));
    if (input.url !== undefined && input.url !== null && input.url !== "") {
      throw new InputError("URL is not used by stdio servers");
    }
    const attemptHeaders = normalizeRecord(input.headers, "Headers");
    if (Object.keys(attemptHeaders).length > 0) {
      throw new InputError("Headers only apply to HTTP servers");
    }
  } else {
    if (input.url !== undefined) url = normalizeUrl(input.url);
    if (input.command !== undefined && input.command !== null && input.command !== "") {
      throw new InputError("Command is not used by HTTP servers");
    }
    const attemptEnv = normalizeRecord(input.env, "Environment variables");
    if (Object.keys(attemptEnv).length > 0) {
      throw new InputError("Environment variables only apply to stdio servers");
    }
  }

  if (input.clearSecrets) {
    envEnc = null;
    headersEnc = null;
  }

  if (existing.transport === "stdio" && input.env !== undefined) {
    const env = normalizeRecord(
      input.env,
      "Environment variables",
      /^[A-Za-z_][A-Za-z0-9_]*$/,
    );
    if (Object.keys(env).length > 0) envEnc = encryptJson(env);
  }

  if (existing.transport === "http" && input.headers !== undefined) {
    const headers = normalizeRecord(input.headers, "Headers");
    if (Object.keys(headers).length > 0) headersEnc = encryptJson(headers);
  }

  const changed =
    command !== existing.command ||
    argsJson !== existing.argsJson ||
    url !== existing.url ||
    envEnc !== existing.envEnc ||
    headersEnc !== existing.headersEnc;

  const now = Date.now();
  getDb()
    .prepare(
      `UPDATE servers SET name = ?, command = ?, argsJson = ?, url = ?, envEnc = ?, headersEnc = ?, enabled = ?, updatedAt = ?
       WHERE id = ? AND hubId = ?`,
    )
    .run(name, command, argsJson, url, envEnc, headersEnc, enabled, now, id, hubId);

  await evictUpstream(id);

  logEvent({
    hubId,
    source: "server",
    serverId: id,
    event: "server_updated",
    message: `Updated server "${name}"${changed ? " (configuration changed)" : ""}`,
    meta: { configChanged: changed, enabled: Boolean(enabled) },
  });

  return getServerWithCounts(hubId, id)!;
}

export async function deleteServer(hubId: string, id: string): Promise<void> {
  const existing = getServerRow(hubId, id);
  await evictUpstream(id);
  const db = getDb();
  const remove = db.transaction(() => {
    db.prepare("DELETE FROM server_tools WHERE serverId = ?").run(id);
    db.prepare("DELETE FROM servers WHERE id = ? AND hubId = ?").run(id, hubId);
  });
  remove();
  logEvent({
    hubId,
    source: "server",
    serverId: id,
    event: "server_removed",
    message: `Removed server "${existing.name}"`,
  });
}
