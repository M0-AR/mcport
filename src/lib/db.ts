import Database from "better-sqlite3";
import path from "node:path";
import { getDataDir } from "./config";

export type Hub = {
  id: string;
  userId: string;
  name: string;
  createdAt: number;
};

export type ApiKeyRow = {
  id: string;
  hubId: string;
  label: string;
  keyHash: string;
  prefix: string;
  last4: string;
  createdAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
};

export type TransportKind = "stdio" | "http";

export type ServerRow = {
  id: string;
  hubId: string;
  name: string;
  slug: string;
  transport: TransportKind;
  command: string | null;
  argsJson: string;
  url: string | null;
  envEnc: string | null;
  headersEnc: string | null;
  enabled: number;
  lastError: string | null;
  lastDiscoveredAt: number | null;
  createdAt: number;
  updatedAt: number;
};

export type ToolRow = {
  id: string;
  serverId: string;
  name: string;
  description: string | null;
  inputSchemaJson: string;
  annotationsJson: string | null;
  hash: string;
  enabled: number;
  changed: number;
  createdAt: number;
  updatedAt: number;
};

export type LogRow = {
  id: number;
  hubId: string | null;
  level: string;
  source: string;
  serverId: string | null;
  toolName: string | null;
  event: string;
  message: string | null;
  metaJson: string | null;
  durationMs: number | null;
  createdAt: number;
};

const store = globalThis as unknown as { __mcportDb?: Database.Database };

export function getDb(): Database.Database {
  if (store.__mcportDb) return store.__mcportDb;

  const db = new Database(path.join(getDataDir(), "mcport.db"));
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  initSchema(db);
  store.__mcportDb = db;
  return db;
}

function initSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS hubs (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      name TEXT NOT NULL,
      createdAt INTEGER NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_hubs_user ON hubs(userId);

    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY,
      hubId TEXT NOT NULL,
      label TEXT NOT NULL,
      keyHash TEXT NOT NULL UNIQUE,
      prefix TEXT NOT NULL,
      last4 TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      lastUsedAt INTEGER,
      revokedAt INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_api_keys_hub ON api_keys(hubId);

    CREATE TABLE IF NOT EXISTS servers (
      id TEXT PRIMARY KEY,
      hubId TEXT NOT NULL,
      name TEXT NOT NULL,
      slug TEXT NOT NULL,
      transport TEXT NOT NULL,
      command TEXT,
      argsJson TEXT NOT NULL DEFAULT '[]',
      url TEXT,
      envEnc TEXT,
      headersEnc TEXT,
      enabled INTEGER NOT NULL DEFAULT 1,
      lastError TEXT,
      lastDiscoveredAt INTEGER,
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_servers_slug ON servers(hubId, slug);

    CREATE TABLE IF NOT EXISTS server_tools (
      id TEXT PRIMARY KEY,
      serverId TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      inputSchemaJson TEXT NOT NULL,
      annotationsJson TEXT,
      hash TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      changed INTEGER NOT NULL DEFAULT 0,
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL,
      UNIQUE(serverId, name)
    );
    CREATE INDEX IF NOT EXISTS idx_server_tools_server ON server_tools(serverId);

    CREATE TABLE IF NOT EXISTS logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hubId TEXT,
      level TEXT NOT NULL,
      source TEXT NOT NULL,
      serverId TEXT,
      toolName TEXT,
      event TEXT NOT NULL,
      message TEXT,
      metaJson TEXT,
      durationMs INTEGER,
      createdAt INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_logs_hub_created ON logs(hubId, createdAt);
  `);
}
