import { generateApiKey, randomId, sha256Hex } from "./crypto";
import { getDb, type ApiKeyRow, type Hub } from "./db";
import { ForbiddenError, InputError, NotFoundError } from "./errors";
import { getHubForUser, getHubRole } from "./hubs";
import { logEvent } from "./logs";

export type SerializedApiKey = {
  id: string;
  label: string;
  prefix: string;
  last4: string;
  createdAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
};

export function serializeApiKey(row: ApiKeyRow): SerializedApiKey {
  return {
    id: row.id,
    label: row.label,
    prefix: row.prefix,
    last4: row.last4,
    createdAt: row.createdAt,
    lastUsedAt: row.lastUsedAt,
    revokedAt: row.revokedAt,
  };
}

export function listApiKeys(
  hubId: string,
  createdBy?: string,
): SerializedApiKey[] {
  const db = getDb();
  const rows = (
    createdBy
      ? db
          .prepare(
            "SELECT * FROM api_keys WHERE hubId = ? AND createdBy = ? ORDER BY createdAt DESC",
          )
          .all(hubId, createdBy)
      : db
          .prepare(
            "SELECT * FROM api_keys WHERE hubId = ? ORDER BY createdAt DESC",
          )
          .all(hubId)
  ) as ApiKeyRow[];
  return rows.map(serializeApiKey);
}

export function createApiKey(
  userId: string,
  hubId: string,
  input: Record<string, unknown>,
): { key: SerializedApiKey; secret: string } {
  const rawLabel = input.label ?? input.name;
  if (typeof rawLabel !== "string" || !rawLabel.trim()) {
    throw new InputError("Key name is required");
  }
  const label = rawLabel.trim().slice(0, 80);
  const generated = generateApiKey();
  const row: ApiKeyRow = {
    id: randomId(),
    hubId,
    label,
    keyHash: generated.hash,
    prefix: generated.prefix,
    last4: generated.last4,
    createdBy: userId,
    createdAt: Date.now(),
    lastUsedAt: null,
    revokedAt: null,
  };
  getDb()
    .prepare(
      `INSERT INTO api_keys (id, hubId, label, keyHash, prefix, last4, createdBy, createdAt, lastUsedAt, revokedAt)
       VALUES (@id, @hubId, @label, @keyHash, @prefix, @last4, @createdBy, @createdAt, @lastUsedAt, @revokedAt)`,
    )
    .run(row);
  logEvent({
    hubId,
    source: "auth",
    event: "api_key_created",
    message: `Created API key "${label}" (${generated.prefix}…${generated.last4})`,
  });
  return { key: serializeApiKey(row), secret: generated.raw };
}

export function updateApiKey(
  userId: string,
  sourceHubId: string,
  id: string,
  input: Record<string, unknown>,
): SerializedApiKey {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM api_keys WHERE id = ? AND hubId = ?")
    .get(id, sourceHubId) as ApiKeyRow | undefined;
  if (!row) throw new NotFoundError("API key not found");
  const sourceHub = getHubForUser(userId, sourceHubId);
  if (!sourceHub) throw new NotFoundError("Hub not found");
  const role = getHubRole(userId, sourceHub);
  if (role !== "owner" && role !== "admin" && row.createdBy !== userId) {
    throw new ForbiddenError("You can only manage your own API keys");
  }
  const label =
    typeof input.label === "string"
      ? input.label.trim().slice(0, 80)
      : row.label;
  if (!label) throw new InputError("Key name is required");
  const targetHubId =
    typeof input.hubId === "string" && input.hubId
      ? input.hubId
      : sourceHubId;
  const moved = targetHubId !== sourceHubId;
  let targetName = "";
  if (moved) {
    if (row.revokedAt) throw new InputError("Revoked keys cannot be moved");
    const targetHub = getHubForUser(userId, targetHubId);
    if (!targetHub) throw new NotFoundError("Target hub not found");
    const targetRole = getHubRole(userId, targetHub);
    if (
      (role !== "owner" && role !== "admin") ||
      (targetRole !== "owner" && targetRole !== "admin")
    ) {
      throw new ForbiddenError(
        "Only hub owners and admins can move API keys",
      );
    }
    targetName = targetHub.name;
    db.prepare(
      "UPDATE api_keys SET label = ?, hubId = ?, createdBy = ? WHERE id = ?",
    ).run(label, targetHubId, userId, id);
    logEvent({
      hubId: sourceHubId,
      source: "auth",
      event: "api_key_moved",
      message: `Moved API key "${row.label}" to "${targetName}"`,
    });
    logEvent({
      hubId: targetHubId,
      source: "auth",
      event: "api_key_moved",
      message: `API key "${label}" moved into this hub`,
    });
  } else {
    db.prepare("UPDATE api_keys SET label = ? WHERE id = ?").run(label, id);
    if (label !== row.label) {
      logEvent({
        hubId: sourceHubId,
        source: "auth",
        event: "api_key_renamed",
        message: `Renamed API key "${row.label}" to "${label}"`,
      });
    }
  }
  return serializeApiKey({ ...row, label });
}

export function rotateApiKey(
  userId: string,
  hub: Hub,
  id: string,
): { key: SerializedApiKey; secret: string } {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM api_keys WHERE id = ? AND hubId = ?")
    .get(id, hub.id) as ApiKeyRow | undefined;
  if (!row) throw new NotFoundError("API key not found");
  const role = getHubRole(userId, hub);
  if (role !== "owner" && role !== "admin" && row.createdBy !== userId) {
    throw new ForbiddenError("You can only rotate your own API keys");
  }
  if (row.revokedAt) throw new InputError("Revoked keys cannot be rotated");
  const generated = generateApiKey();
  db.prepare(
    "UPDATE api_keys SET keyHash = ?, prefix = ?, last4 = ?, lastUsedAt = NULL WHERE id = ?",
  ).run(generated.hash, generated.prefix, generated.last4, id);
  logEvent({
    hubId: hub.id,
    source: "auth",
    event: "api_key_rotated",
    message: `Rotated API key "${row.label}"`,
  });
  return {
    key: serializeApiKey({
      ...row,
      keyHash: generated.hash,
      prefix: generated.prefix,
      last4: generated.last4,
      lastUsedAt: null,
    }),
    secret: generated.raw,
  };
}

export function revokeApiKey(
  userId: string,
  hub: Hub,
  id: string,
): SerializedApiKey {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM api_keys WHERE id = ? AND hubId = ?")
    .get(id, hub.id) as ApiKeyRow | undefined;
  if (!row) throw new NotFoundError("API key not found");
  const role = getHubRole(userId, hub);
  if (role !== "owner" && role !== "admin" && row.createdBy !== userId) {
    throw new ForbiddenError("You can only revoke your own API keys");
  }
  if (row.revokedAt) return serializeApiKey(row);
  const now = Date.now();
  db.prepare("UPDATE api_keys SET revokedAt = ? WHERE id = ?").run(now, id);
  logEvent({
    hubId: hub.id,
    source: "auth",
    event: "api_key_revoked",
    message: `Revoked API key "${row.label}" (${row.prefix}…${row.last4})`,
  });
  return serializeApiKey({ ...row, revokedAt: now });
}

export function authenticateApiKey(
  rawToken: string,
): { hub: Hub; key: ApiKeyRow } | null {
  const db = getDb();
  const key = db
    .prepare("SELECT * FROM api_keys WHERE keyHash = ?")
    .get(sha256Hex(rawToken)) as ApiKeyRow | undefined;
  if (!key || key.revokedAt) return null;
  const hub = db
    .prepare("SELECT * FROM hubs WHERE id = ?")
    .get(key.hubId) as Hub | undefined;
  if (!hub) return null;
  db.prepare("UPDATE api_keys SET lastUsedAt = ? WHERE id = ?").run(
    Date.now(),
    key.id,
  );
  return { hub, key };
}
