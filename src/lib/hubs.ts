import { cookies } from "next/headers";
import { randomId } from "./crypto";
import { getDb, type Hub, type HubMemberRole } from "./db";
import {
  ForbiddenError,
  InputError,
  NotFoundError,
} from "./errors";
import { removeMaterializedServerFiles } from "./files";
import { logEvent } from "./logs";
import { evictUpstream } from "./mcp-upstream";

export const HUB_COOKIE = "mcport_hub";

export function listHubs(userId: string): Hub[] {
  return getDb()
    .prepare(
      `SELECT h.* FROM hubs h
       JOIN hub_members m ON m.hubId = h.id
       WHERE m.userId = ?
       ORDER BY h.createdAt ASC`,
    )
    .all(userId) as Hub[];
}

export function getHubForUser(userId: string, id: string): Hub | undefined {
  return getDb()
    .prepare(
      `SELECT h.* FROM hubs h
       JOIN hub_members m ON m.hubId = h.id
       WHERE m.userId = ? AND h.id = ?`,
    )
    .get(userId, id) as Hub | undefined;
}

export function getHubRole(
  userId: string,
  hub: Hub,
): HubMemberRole | undefined {
  if (hub.userId === userId) return "owner";
  const row = getDb()
    .prepare("SELECT role FROM hub_members WHERE hubId = ? AND userId = ?")
    .get(hub.id, userId) as { role: HubMemberRole } | undefined;
  return row?.role;
}

export function getOrCreateHub(userId: string, name = "Personal"): Hub {
  const existing = listHubs(userId)[0];
  if (existing) return existing;
  return insertHub(userId, name);
}

export async function getActiveHub(userId: string): Promise<Hub> {
  const hubs = listHubs(userId);
  if (hubs.length === 0) return getOrCreateHub(userId);
  const store = await cookies();
  const selected = store.get(HUB_COOKIE)?.value;
  return hubs.find((hub) => hub.id === selected) ?? hubs[0];
}

function normalizeHubName(rawName: unknown): string {
  if (typeof rawName !== "string" || !rawName.trim()) {
    throw new InputError("Hub name is required");
  }
  const name = rawName.trim();
  if (name.length > 60) {
    throw new InputError("Hub name must be 60 characters or fewer");
  }
  return name;
}

function assertUniqueHubName(userId: string, name: string, excludeId = ""): void {
  const duplicate = getDb()
    .prepare(
      `SELECT 1 FROM hubs h
       JOIN hub_members m ON m.hubId = h.id
       WHERE m.userId = ? AND h.id != ? AND h.name = ? COLLATE NOCASE`,
    )
    .get(userId, excludeId, name);
  if (duplicate) throw new InputError("A hub with that name already exists");
}

export function createHub(userId: string, rawName: unknown): Hub {
  const name = normalizeHubName(rawName);
  assertUniqueHubName(userId, name);
  return insertHub(userId, name);
}

export function renameHub(
  userId: string,
  hubId: string,
  rawName: unknown,
): Hub {
  const hub = getHubForUser(userId, hubId);
  if (!hub) throw new NotFoundError("Hub not found");
  const role = getHubRole(userId, hub);
  if (role !== "owner" && role !== "admin") {
    throw new ForbiddenError("Only hub owners and admins can rename hubs");
  }
  const name = normalizeHubName(rawName);
  if (name === hub.name) return hub;
  assertUniqueHubName(userId, name, hub.id);
  getDb().prepare("UPDATE hubs SET name = ? WHERE id = ?").run(name, hub.id);
  logEvent({
    hubId: hub.id,
    source: "auth",
    event: "hub_renamed",
    message: `Renamed hub "${hub.name}" to "${name}"`,
  });
  return { ...hub, name };
}

export async function deleteHub(
  userId: string,
  hubId: string,
  rawName: unknown,
): Promise<void> {
  const hub = getHubForUser(userId, hubId);
  if (!hub) throw new NotFoundError("Hub not found");
  if (getHubRole(userId, hub) !== "owner") {
    throw new ForbiddenError("Only the hub owner can delete a hub");
  }
  if (typeof rawName !== "string" || rawName.trim() !== hub.name) {
    throw new InputError("Type the hub name exactly to confirm deletion");
  }
  const db = getDb();
  const membership = db
    .prepare("SELECT COUNT(*) AS count FROM hub_members WHERE userId = ?")
    .get(userId) as { count: number };
  if (membership.count <= 1) {
    throw new InputError("You must keep at least one hub");
  }
  const serverIds = (
    db
      .prepare("SELECT id FROM servers WHERE hubId = ?")
      .all(hub.id) as Array<{ id: string }>
  ).map((row) => row.id);
  for (const serverId of serverIds) {
    await evictUpstream(serverId);
    removeMaterializedServerFiles(serverId);
  }
  const remove = db.transaction(() => {
    db.prepare(
      `DELETE FROM server_tools WHERE serverId IN (
         SELECT id FROM servers WHERE hubId = ?
       )`,
    ).run(hub.id);
    db.prepare(
      `DELETE FROM server_primitives WHERE serverId IN (
         SELECT id FROM servers WHERE hubId = ?
       )`,
    ).run(hub.id);
    db.prepare("DELETE FROM oauth_flows WHERE hubId = ?").run(hub.id);
    db.prepare("DELETE FROM server_file_mappings WHERE hubId = ?").run(hub.id);
    db.prepare("DELETE FROM hub_files WHERE hubId = ?").run(hub.id);
    db.prepare("DELETE FROM server_access WHERE hubId = ?").run(hub.id);
    db.prepare("DELETE FROM servers WHERE hubId = ?").run(hub.id);
    db.prepare("DELETE FROM api_keys WHERE hubId = ?").run(hub.id);
    db.prepare("DELETE FROM provider_keys WHERE hubId = ?").run(hub.id);
    db.prepare("DELETE FROM hub_invites WHERE hubId = ?").run(hub.id);
    db.prepare("DELETE FROM hub_shares WHERE hubId = ?").run(hub.id);
    db.prepare("DELETE FROM hub_members WHERE hubId = ?").run(hub.id);
    db.prepare("DELETE FROM notifications WHERE hubId = ?").run(hub.id);
    db.prepare("DELETE FROM logs WHERE hubId = ?").run(hub.id);
    db.prepare("DELETE FROM hubs WHERE id = ?").run(hub.id);
  });
  remove();
  const store = await cookies();
  if (store.get(HUB_COOKIE)?.value === hub.id) store.delete(HUB_COOKIE);
  logEvent({
    hubId: null,
    source: "auth",
    event: "hub_deleted",
    message: `Deleted hub "${hub.name}"`,
  });
}

export async function setActiveHub(userId: string, hubId: unknown): Promise<Hub> {
  if (typeof hubId !== "string" || !hubId) {
    throw new InputError("Hub id is required");
  }
  const hub = getHubForUser(userId, hubId);
  if (!hub) throw new NotFoundError("Hub not found");
  const store = await cookies();
  store.set(HUB_COOKIE, hub.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return hub;
}

function insertHub(userId: string, name: string): Hub {
  const hub: Hub = {
    id: randomId(),
    userId,
    name,
    createdAt: Date.now(),
  };
  const db = getDb();
  const insert = db.transaction(() => {
    db.prepare(
      "INSERT INTO hubs (id, userId, name, createdAt) VALUES (@id, @userId, @name, @createdAt)",
    ).run(hub);
    db.prepare(
      `INSERT INTO hub_members (id, hubId, userId, role, createdAt)
       VALUES (?, ?, ?, 'owner', ?)`,
    ).run(randomId(), hub.id, userId, hub.createdAt);
  });
  insert();
  return hub;
}
