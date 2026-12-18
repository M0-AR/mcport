import crypto from "node:crypto";
import { getDb, type Hub, type HubInviteRow, type HubMemberRole } from "./db";
import { ForbiddenError, InputError, NotFoundError } from "./errors";
import { getHubForUser, getHubRole } from "./hubs";
import { randomId, sha256Hex } from "./crypto";
import { notifyHubStaff } from "./notifications";
import type { SessionUser } from "./session";

export type TeamMember = {
  id: string;
  userId: string;
  email: string;
  name: string;
  role: HubMemberRole;
  createdAt: number;
};

export type TeamInvite = {
  id: string;
  email: string;
  role: HubMemberRole;
  expiresAt: number;
  createdAt: number;
};

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function isEmail(value: unknown): value is string {
  return typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function normalizeRole(value: unknown): Exclude<HubMemberRole, "owner"> {
  if (value === "admin" || value === "member") return value;
  throw new InputError("Role must be admin or member");
}

export function listMembers(hubId: string): TeamMember[] {
  return getDb()
    .prepare(
      `SELECT m.id, m.userId, m.role, m.createdAt,
        COALESCE(u.email, '') AS email, COALESCE(u.name, '') AS name
       FROM hub_members m
       LEFT JOIN "user" u ON u.id = m.userId
       WHERE m.hubId = ?
       ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,
         m.createdAt ASC`,
    )
    .all(hubId) as TeamMember[];
}

export function listInvites(hubId: string): TeamInvite[] {
  return getDb()
    .prepare(
      `SELECT id, email, role, expiresAt, createdAt FROM hub_invites
       WHERE hubId = ? AND acceptedAt IS NULL AND expiresAt > ?
       ORDER BY createdAt DESC`,
    )
    .all(hubId, Date.now()) as TeamInvite[];
}

export function requireTeamManager(
  userId: string,
  hubId: string,
): { hub: Hub; role: HubMemberRole } {
  const hub = getHubForUser(userId, hubId);
  if (!hub) throw new NotFoundError("Hub not found");
  const role = getHubRole(userId, hub);
  if (role !== "owner" && role !== "admin") {
    throw new ForbiddenError("Only hub owners and admins can manage the team");
  }
  return { hub, role };
}

export function createInvite(
  user: SessionUser,
  hubId: string,
  input: Record<string, unknown>,
): { invite: TeamInvite; token: string } {
  const { hub } = requireTeamManager(user.id, hubId);
  const email = typeof input.email === "string" ? input.email.trim() : "";
  if (!isEmail(email)) throw new InputError("Enter a valid email address");
  const role = normalizeRole(input.role);
  const db = getDb();
  const existing = db
    .prepare(
      `SELECT 1 FROM hub_members m
       JOIN "user" u ON u.id = m.userId
       WHERE m.hubId = ? AND lower(u.email) = lower(?)`,
    )
    .get(hub.id, email);
  if (existing) throw new InputError("That person is already on this team");

  const token = crypto.randomBytes(24).toString("base64url");
  const row: HubInviteRow = {
    id: randomId(),
    hubId: hub.id,
    email,
    role,
    tokenHash: sha256Hex(token),
    invitedBy: user.id,
    expiresAt: Date.now() + INVITE_TTL_MS,
    acceptedAt: null,
    createdAt: Date.now(),
  };
  db.prepare(
    `INSERT INTO hub_invites (id, hubId, email, role, tokenHash, invitedBy, expiresAt, acceptedAt, createdAt)
     VALUES (@id, @hubId, @email, @role, @tokenHash, @invitedBy, @expiresAt, @acceptedAt, @createdAt)`,
  ).run(row);
  return {
    invite: {
      id: row.id,
      email: row.email,
      role: row.role,
      expiresAt: row.expiresAt,
      createdAt: row.createdAt,
    },
    token,
  };
}

export function acceptInvite(
  user: SessionUser,
  rawToken: string,
): { hubId: string } {
  if (!rawToken) throw new InputError("Invite token is required");
  const db = getDb();
  const invite = db
    .prepare("SELECT * FROM hub_invites WHERE tokenHash = ?")
    .get(sha256Hex(rawToken)) as HubInviteRow | undefined;
  if (!invite) throw new NotFoundError("Invite not found");
  if (invite.acceptedAt) throw new InputError("This invite was already used");
  if (invite.expiresAt < Date.now()) {
    throw new InputError("This invite has expired");
  }
  if (invite.email.toLowerCase() !== user.email.toLowerCase()) {
    throw new ForbiddenError(
      `This invite was sent to ${invite.email}. Sign in with that email to accept it.`,
    );
  }

  const hub = db
    .prepare("SELECT * FROM hubs WHERE id = ?")
    .get(invite.hubId) as Hub | undefined;
  if (!hub) throw new NotFoundError("Hub not found");

  const now = Date.now();
  db.transaction(() => {
    const existing = db
      .prepare("SELECT 1 FROM hub_members WHERE hubId = ? AND userId = ?")
      .get(invite.hubId, user.id);
    if (!existing) {
      db.prepare(
        `INSERT INTO hub_members (id, hubId, userId, role, createdAt)
         VALUES (?, ?, ?, ?, ?)`,
      ).run(randomId(), invite.hubId, user.id, invite.role, now);
    }
    db.prepare("UPDATE hub_invites SET acceptedAt = ? WHERE id = ?").run(
      now,
      invite.id,
    );
  })();
  notifyHubStaff(invite.hubId, user.id, {
    type: "team_joined",
    title: `${user.email} joined "${hub.name}"`,
    body: `They joined with the ${invite.role} role.`,
    link: "/teams",
  });
  return { hubId: invite.hubId };
}

export function removeMember(
  actor: SessionUser,
  hubId: string,
  memberId: string,
): void {
  const { hub, role } = requireTeamManager(actor.id, hubId);
  const db = getDb();
  const target = db
    .prepare("SELECT * FROM hub_members WHERE id = ? AND hubId = ?")
    .get(memberId, hub.id) as
    | { id: string; userId: string; role: HubMemberRole }
    | undefined;
  if (!target) throw new NotFoundError("Team member not found");
  if (target.role === "owner") {
    throw new ForbiddenError("The hub owner cannot be removed");
  }
  if (role === "admin" && target.role === "admin") {
    throw new ForbiddenError("Only the owner can remove an admin");
  }
  const now = Date.now();
  db.transaction(() => {
    db.prepare("DELETE FROM hub_members WHERE id = ?").run(target.id);
    db.prepare(
      "DELETE FROM server_access WHERE hubId = ? AND userId = ?",
    ).run(hub.id, target.userId);
    db.prepare(
      "UPDATE api_keys SET revokedAt = ? WHERE hubId = ? AND createdBy = ? AND revokedAt IS NULL",
    ).run(now, hub.id, target.userId);
  })();
  notifyHubStaff(hub.id, actor.id, {
    type: "team_removed",
    title: `A member was removed from "${hub.name}"`,
    body: "Their access to this hub has ended.",
    link: "/teams",
  });
}

export function changeRole(
  actor: SessionUser,
  hubId: string,
  memberId: string,
  rawRole: unknown,
): void {
  const { hub } = requireTeamManager(actor.id, hubId);
  if (getHubRole(actor.id, hub) !== "owner") {
    throw new ForbiddenError("Only the owner can change roles");
  }
  const role = normalizeRole(rawRole);
  const db = getDb();
  const target = db
    .prepare("SELECT * FROM hub_members WHERE id = ? AND hubId = ?")
    .get(memberId, hub.id) as
    | { id: string; userId: string; role: HubMemberRole }
    | undefined;
  if (!target) throw new NotFoundError("Team member not found");
  if (target.role === "owner") {
    throw new ForbiddenError("The owner role cannot be changed");
  }
  db.prepare("UPDATE hub_members SET role = ? WHERE id = ?").run(
    role,
    target.id,
  );
  notifyHubStaff(hub.id, actor.id, {
    type: "team_role_changed",
    title: `${actor.email} changed a team role in "${hub.name}"`,
    body: `The member is now an ${role}.`,
    link: "/teams",
  });
}

export function revokeInvite(
  actor: SessionUser,
  hubId: string,
  inviteId: string,
): void {
  const { hub } = requireTeamManager(actor.id, hubId);
  const result = getDb()
    .prepare("DELETE FROM hub_invites WHERE id = ? AND hubId = ?")
    .run(inviteId, hub.id);
  if (result.changes === 0) throw new NotFoundError("Invite not found");
}
