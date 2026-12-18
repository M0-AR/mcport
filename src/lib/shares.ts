import crypto from "node:crypto";
import { randomId, sha256Hex } from "./crypto";
import { getDb, type Hub, type HubShareRow, type ServerRow } from "./db";
import { ForbiddenError, InputError, NotFoundError } from "./errors";
import { getHubRole } from "./hubs";
import { logEvent } from "./logs";

export type ShareView = {
  id: string;
  label: string;
  scope: "hub" | "server";
  serverId: string | null;
  serverName: string | null;
  createdAt: number;
  revokedAt: number | null;
};

export type ResolvedShare = {
  share: HubShareRow;
  hub: Hub;
  server: ServerRow | null;
};

export function listShares(hubId: string): ShareView[] {
  return getDb()
    .prepare(
      `SELECT sh.id, sh.label, sh.serverId, sh.createdAt, sh.revokedAt,
        s.name AS serverName
       FROM hub_shares sh
       LEFT JOIN servers s ON s.id = sh.serverId
       WHERE sh.hubId = ?
       ORDER BY sh.createdAt DESC`,
    )
    .all(hubId)
    .map((row) => {
      const value = row as Omit<ShareView, "scope">;
      return {
        ...value,
        scope: value.serverId ? "server" : "hub",
      };
    });
}

export function createShare(
  userId: string,
  hub: Hub,
  rawServerId: unknown,
): { share: ShareView; token: string } {
  const role = getHubRole(userId, hub);
  if (role !== "owner" && role !== "admin") {
    throw new ForbiddenError("Only hub owners and admins can create share links");
  }
  const db = getDb();
  let server: ServerRow | null = null;
  if (typeof rawServerId === "string" && rawServerId) {
    server =
      (db
        .prepare("SELECT * FROM servers WHERE id = ? AND hubId = ?")
        .get(rawServerId, hub.id) as ServerRow | undefined) ?? null;
    if (!server) throw new NotFoundError("Server not found");
  } else if (rawServerId !== undefined && rawServerId !== null && rawServerId !== "") {
    throw new InputError("Invalid server id");
  }

  const token = crypto.randomBytes(24).toString("base64url");
  const row: HubShareRow = {
    id: randomId(),
    hubId: hub.id,
    serverId: server?.id ?? null,
    label: server ? `${server.name} (server)` : `${hub.name} (hub)`,
    tokenHash: sha256Hex(token),
    createdBy: userId,
    createdAt: Date.now(),
    revokedAt: null,
  };
  db.prepare(
    `INSERT INTO hub_shares (id, hubId, serverId, label, tokenHash, createdBy, createdAt, revokedAt)
     VALUES (@id, @hubId, @serverId, @label, @tokenHash, @createdBy, @createdAt, @revokedAt)`,
  ).run(row);
  logEvent({
    hubId: hub.id,
    source: "auth",
    event: "share_created",
    message: `Created read-only share link "${row.label}"`,
    meta: { shareId: row.id, serverId: row.serverId },
  });
  return {
    share: {
      id: row.id,
      label: row.label,
      scope: server ? "server" : "hub",
      serverId: row.serverId,
      serverName: server?.name ?? null,
      createdAt: row.createdAt,
      revokedAt: row.revokedAt,
    },
    token,
  };
}

export function revokeShare(userId: string, hub: Hub, id: string): void {
  const role = getHubRole(userId, hub);
  if (role !== "owner" && role !== "admin") {
    throw new ForbiddenError("Only hub owners and admins can revoke share links");
  }
  const result = getDb()
    .prepare(
      "UPDATE hub_shares SET revokedAt = ? WHERE id = ? AND hubId = ? AND revokedAt IS NULL",
    )
    .run(Date.now(), id, hub.id);
  if (result.changes === 0) throw new NotFoundError("Share link not found");
  logEvent({
    hubId: hub.id,
    source: "auth",
    event: "share_revoked",
    message: "Revoked a read-only share link",
    meta: { shareId: id },
  });
}

export function resolveShare(rawToken: string): ResolvedShare | null {
  if (!rawToken) return null;
  const db = getDb();
  const share = db
    .prepare("SELECT * FROM hub_shares WHERE tokenHash = ? AND revokedAt IS NULL")
    .get(sha256Hex(rawToken)) as HubShareRow | undefined;
  if (!share) return null;
  const hub = db
    .prepare("SELECT * FROM hubs WHERE id = ?")
    .get(share.hubId) as Hub | undefined;
  if (!hub) return null;
  let server: ServerRow | null = null;
  if (share.serverId) {
    server =
      (db
        .prepare("SELECT * FROM servers WHERE id = ? AND hubId = ?")
        .get(share.serverId, hub.id) as ServerRow | undefined) ?? null;
    if (!server) return null;
  }
  return { share, hub, server };
}
