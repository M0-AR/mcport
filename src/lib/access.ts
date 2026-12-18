import { randomId } from "./crypto";
import { getDb, type ApiKeyRow, type Hub, type HubMemberRole } from "./db";
import { ForbiddenError, InputError, NotFoundError } from "./errors";
import { getHubRole } from "./hubs";
import { logEvent } from "./logs";

export function isHubManager(role: HubMemberRole | undefined): boolean {
  return role === "owner" || role === "admin";
}

export function requireHubManager(userId: string, hub: Hub): HubMemberRole {
  const role = getHubRole(userId, hub);
  if (!isHubManager(role)) {
    throw new ForbiddenError("Only hub owners and admins can manage servers");
  }
  return role as HubMemberRole;
}

export function accessibleServerIds(
  userId: string,
  hub: Hub,
): Set<string> | null {
  const role = getHubRole(userId, hub);
  if (!role) return new Set();
  if (isHubManager(role)) return null;
  const rows = getDb()
    .prepare(
      "SELECT serverId FROM server_access WHERE hubId = ? AND userId = ?",
    )
    .all(hub.id, userId) as Array<{ serverId: string }>;
  return new Set(rows.map((row) => row.serverId));
}

export function canAccessServer(
  userId: string,
  hub: Hub,
  serverId: string,
): boolean {
  const role = getHubRole(userId, hub);
  if (!role) return false;
  if (isHubManager(role)) return true;
  const row = getDb()
    .prepare(
      "SELECT 1 FROM server_access WHERE hubId = ? AND serverId = ? AND userId = ?",
    )
    .get(hub.id, serverId, userId);
  return Boolean(row);
}

export function requireServerAccess(
  userId: string,
  hub: Hub,
  serverId: string,
): void {
  if (!canAccessServer(userId, hub, serverId)) {
    throw new NotFoundError("Server not found");
  }
}

export function canKeyAccessServer(
  key: ApiKeyRow,
  hub: Hub,
  serverId: string,
): boolean {
  return canAccessServer(key.createdBy ?? hub.userId, hub, serverId);
}

export function listServerAccessUserIds(serverId: string): string[] {
  return (
    getDb()
      .prepare("SELECT userId FROM server_access WHERE serverId = ?")
      .all(serverId) as Array<{ userId: string }>
  ).map((row) => row.userId);
}

export function setServerAccess(
  actorId: string,
  hub: Hub,
  serverId: string,
  rawUserId: unknown,
  allowed: unknown,
): void {
  requireHubManager(actorId, hub);
  if (typeof rawUserId !== "string" || !rawUserId) {
    throw new InputError("userId is required");
  }
  if (typeof allowed !== "boolean") {
    throw new InputError("allowed must be a boolean");
  }
  const db = getDb();
  const server = db
    .prepare("SELECT name FROM servers WHERE id = ? AND hubId = ?")
    .get(serverId, hub.id) as { name: string } | undefined;
  if (!server) throw new NotFoundError("Server not found");
  const member = db
    .prepare("SELECT role FROM hub_members WHERE hubId = ? AND userId = ?")
    .get(hub.id, rawUserId) as { role: HubMemberRole } | undefined;
  if (!member) throw new NotFoundError("Team member not found");
  if (isHubManager(member.role)) {
    throw new InputError("Owners and admins already have access to all servers");
  }
  if (allowed) {
    const existing = db
      .prepare(
        "SELECT 1 FROM server_access WHERE serverId = ? AND userId = ?",
      )
      .get(serverId, rawUserId);
    if (!existing) {
      db.prepare(
        `INSERT INTO server_access (id, hubId, serverId, userId, createdAt)
         VALUES (?, ?, ?, ?, ?)`,
      ).run(randomId(), hub.id, serverId, rawUserId, Date.now());
      logEvent({
        hubId: hub.id,
        source: "auth",
        serverId,
        event: "server_access_granted",
        message: `Granted a member access to "${server.name}"`,
        meta: { userId: rawUserId },
      });
    }
  } else {
    const result = db
      .prepare("DELETE FROM server_access WHERE serverId = ? AND userId = ?")
      .run(serverId, rawUserId);
    if (result.changes > 0) {
      logEvent({
        hubId: hub.id,
        source: "auth",
        serverId,
        event: "server_access_revoked",
        message: `Revoked a member's access to "${server.name}"`,
        meta: { userId: rawUserId },
      });
    }
  }
}
