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
  createdBy: string | null;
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
  description: string | null;
  catalogId: string | null;
  transport: TransportKind;
  command: string | null;
  argsJson: string;
  url: string | null;
  envEnc: string | null;
  headersEnc: string | null;
  oauthClientId: string | null;
  oauthClientSecretEnc: string | null;
  oauthScopes: string | null;
  oauthClientInfoEnc: string | null;
  oauthTokenEnc: string | null;
  notes: string | null;
  customInstructions: string | null;
  enabled: number;
  lastError: string | null;
  lastDiscoveredAt: number | null;
  createdAt: number;
  updatedAt: number;
};

export type PrimitiveKind = "resource" | "resource_template" | "prompt";

export type ServerPrimitiveRow = {
  id: string;
  serverId: string;
  kind: PrimitiveKind;
  name: string;
  description: string | null;
  payloadJson: string;
  createdAt: number;
  updatedAt: number;
};

export type ProviderKeyRow = {
  id: string;
  hubId: string;
  provider: string;
  keyEnc: string;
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

export type HubMemberRole = "owner" | "admin" | "member";

export type HubMemberRow = {
  id: string;
  hubId: string;
  userId: string;
  role: HubMemberRole;
  createdAt: number;
};

export type HubInviteRow = {
  id: string;
  hubId: string;
  email: string;
  role: HubMemberRole;
  tokenHash: string;
  invitedBy: string;
  expiresAt: number;
  acceptedAt: number | null;
  createdAt: number;
};

export type HubShareRow = {
  id: string;
  hubId: string;
  serverId: string | null;
  label: string;
  tokenHash: string;
  createdBy: string;
  createdAt: number;
  revokedAt: number | null;
};

export type NotificationRow = {
  id: string;
  userId: string;
  hubId: string | null;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: number | null;
  createdAt: number;
};

export type CatalogRatingRow = {
  id: string;
  catalogId: string;
  userId: string;
  rating: number;
  createdAt: number;
  updatedAt: number;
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
    DROP INDEX IF EXISTS idx_hubs_user;
    CREATE INDEX IF NOT EXISTS idx_hubs_user_id ON hubs(userId);

    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY,
      hubId TEXT NOT NULL,
      label TEXT NOT NULL,
      keyHash TEXT NOT NULL UNIQUE,
      prefix TEXT NOT NULL,
      last4 TEXT NOT NULL,
      createdBy TEXT,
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
      description TEXT,
      transport TEXT NOT NULL,
      command TEXT,
      argsJson TEXT NOT NULL DEFAULT '[]',
      url TEXT,
      envEnc TEXT,
      headersEnc TEXT,
      notes TEXT,
      customInstructions TEXT,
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

    CREATE TABLE IF NOT EXISTS server_primitives (
      id TEXT PRIMARY KEY,
      serverId TEXT NOT NULL,
      kind TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      payloadJson TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_primitives_server ON server_primitives(serverId, kind);

    CREATE TABLE IF NOT EXISTS hub_files (
      id TEXT PRIMARY KEY,
      hubId TEXT NOT NULL,
      name TEXT NOT NULL,
      contentEnc TEXT NOT NULL,
      size INTEGER NOT NULL,
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL,
      UNIQUE(hubId, name)
    );

    CREATE TABLE IF NOT EXISTS server_file_mappings (
      id TEXT PRIMARY KEY,
      hubId TEXT NOT NULL,
      serverId TEXT NOT NULL,
      fileId TEXT NOT NULL,
      envName TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      UNIQUE(serverId, envName)
    );
    CREATE INDEX IF NOT EXISTS idx_file_mappings_server ON server_file_mappings(serverId);

    CREATE TABLE IF NOT EXISTS oauth_flows (
      state TEXT PRIMARY KEY,
      hubId TEXT NOT NULL,
      serverId TEXT NOT NULL,
      verifierEnc TEXT,
      createdAt INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS provider_keys (
      id TEXT PRIMARY KEY,
      hubId TEXT NOT NULL,
      provider TEXT NOT NULL,
      keyEnc TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL,
      UNIQUE(hubId, provider)
    );

    CREATE TABLE IF NOT EXISTS server_access (
      id TEXT PRIMARY KEY,
      hubId TEXT NOT NULL,
      serverId TEXT NOT NULL,
      userId TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      UNIQUE(serverId, userId)
    );
    CREATE INDEX IF NOT EXISTS idx_server_access_hub_user ON server_access(hubId, userId);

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

    CREATE TABLE IF NOT EXISTS hub_members (
      id TEXT PRIMARY KEY,
      hubId TEXT NOT NULL,
      userId TEXT NOT NULL,
      role TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      UNIQUE(hubId, userId)
    );
    CREATE INDEX IF NOT EXISTS idx_hub_members_user ON hub_members(userId);

    CREATE TABLE IF NOT EXISTS hub_invites (
      id TEXT PRIMARY KEY,
      hubId TEXT NOT NULL,
      email TEXT NOT NULL,
      role TEXT NOT NULL,
      tokenHash TEXT NOT NULL UNIQUE,
      invitedBy TEXT NOT NULL,
      expiresAt INTEGER NOT NULL,
      acceptedAt INTEGER,
      createdAt INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_hub_invites_hub ON hub_invites(hubId);

    CREATE TABLE IF NOT EXISTS hub_shares (
      id TEXT PRIMARY KEY,
      hubId TEXT NOT NULL,
      serverId TEXT,
      label TEXT NOT NULL,
      tokenHash TEXT NOT NULL UNIQUE,
      createdBy TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      revokedAt INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_hub_shares_hub ON hub_shares(hubId);

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      hubId TEXT,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT,
      link TEXT,
      readAt INTEGER,
      createdAt INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(userId, createdAt);

    CREATE TABLE IF NOT EXISTS catalog_ratings (
      id TEXT PRIMARY KEY,
      catalogId TEXT NOT NULL,
      userId TEXT NOT NULL,
      rating INTEGER NOT NULL,
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL,
      UNIQUE(catalogId, userId)
    );
    CREATE INDEX IF NOT EXISTS idx_catalog_ratings_catalog ON catalog_ratings(catalogId);
  `);

  db.exec(`
    INSERT OR IGNORE INTO hub_members (id, hubId, userId, role, createdAt)
    SELECT lower(hex(randomblob(16))), id, userId, 'owner', createdAt FROM hubs;
  `);

  ensureColumn(db, "servers", "description", "TEXT");
  ensureColumn(db, "servers", "catalogId", "TEXT");
  ensureColumn(db, "servers", "notes", "TEXT");
  ensureColumn(db, "servers", "customInstructions", "TEXT");
  ensureColumn(db, "servers", "oauthClientId", "TEXT");
  ensureColumn(db, "servers", "oauthClientSecretEnc", "TEXT");
  ensureColumn(db, "servers", "oauthScopes", "TEXT");
  ensureColumn(db, "servers", "oauthClientInfoEnc", "TEXT");
  ensureColumn(db, "servers", "oauthTokenEnc", "TEXT");
  ensureColumn(db, "api_keys", "createdBy", "TEXT");
  db.exec(`
    UPDATE api_keys
    SET createdBy = (
      SELECT userId FROM hubs WHERE hubs.id = api_keys.hubId
    )
    WHERE createdBy IS NULL;
  `);
}

function ensureColumn(
  db: Database.Database,
  table: string,
  column: string,
  definition: string,
): void {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as {
    name: string;
  }[];
  if (!columns.some((item) => item.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
