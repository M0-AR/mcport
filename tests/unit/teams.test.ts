import { beforeEach, describe, expect, it } from "vitest";
import { getDb, type Hub } from "@/lib/db";
import { ForbiddenError, InputError, NotFoundError } from "@/lib/errors";
import { createHub } from "@/lib/hubs";
import { createApiKey } from "@/lib/keys";
import { setServerAccess } from "@/lib/access";
import { createServer } from "@/lib/servers";
import {
  acceptInvite,
  changeRole,
  createInvite,
  listInvites,
  listMembers,
  removeMember,
  requireTeamManager,
  revokeInvite,
} from "@/lib/teams";
import { addMember, createUser } from "./helpers";

let owner: { id: string; email: string; name: string };
let admin: { id: string; email: string; name: string };
let member: { id: string; email: string; name: string };
let newcomer: { id: string; email: string; name: string };
let hub: Hub;
let run = 0;
let emails: {
  owner: string;
  admin: string;
  member: string;
  newcomer: string;
};

beforeEach(() => {
  run += 1;
  emails = {
    owner: `owner-${run}@team.test`,
    admin: `admin-${run}@team.test`,
    member: `member-${run}@team.test`,
    newcomer: `newcomer-${run}@team.test`,
  };
  owner = createUser(undefined, emails.owner, "Owner Person");
  admin = createUser(undefined, emails.admin, "Admin Person");
  member = createUser(undefined, emails.member, "Member Person");
  newcomer = createUser(undefined, emails.newcomer, "Newcomer Person");
  hub = createHub(owner.id, "Team Hub");
  addMember(hub, admin.id, "admin");
  addMember(hub, member.id, "member");
});

function findMemberRow(userId: string) {
  return getDb()
    .prepare("SELECT * FROM hub_members WHERE hubId = ? AND userId = ?")
    .get(hub.id, userId) as {
    id: string;
    userId: string;
    role: string;
  };
}

describe("listMembers", () => {
  it("joins user profile data and orders by role then join time", () => {
    const members = listMembers(hub.id);
    expect(members.map((item) => item.role)).toEqual([
      "owner",
      "admin",
      "member",
    ]);
    expect(members[0]).toMatchObject({
      userId: owner.id,
      email: emails.owner,
      name: "Owner Person",
    });
    expect(members[1].email).toBe(emails.admin);
  });
});

describe("requireTeamManager", () => {
  it("returns the hub and role or throws", () => {
    expect(requireTeamManager(owner.id, hub.id).role).toBe("owner");
    expect(requireTeamManager(admin.id, hub.id).role).toBe("admin");
    expect(() => requireTeamManager(member.id, hub.id)).toThrow(ForbiddenError);
    expect(() => requireTeamManager(newcomer.id, hub.id)).toThrow(
      NotFoundError,
    );
  });
});

describe("createInvite / listInvites / revokeInvite", () => {
  it("creates invites with a hashed token and expiry", () => {
    const before = Date.now();
    const { invite, token } = createInvite(owner, hub.id, {
      email: `  ${emails.newcomer} `,
      role: "member",
    });
    expect(invite.email).toBe(emails.newcomer);
    expect(invite.role).toBe("member");
    expect(invite.expiresAt).toBeGreaterThan(before + 6 * 24 * 60 * 60 * 1000);
    expect(token.length).toBeGreaterThan(20);
    const row = getDb()
      .prepare("SELECT tokenHash FROM hub_invites WHERE id = ?")
      .get(invite.id) as { tokenHash: string };
    expect(row.tokenHash).not.toBe(token);
    expect(listInvites(hub.id).map((item) => item.id)).toContain(invite.id);
  });

  it("allows admins and rejects invalid input, members and duplicates", () => {
    expect(() =>
      createInvite(admin, hub.id, { email: emails.newcomer, role: "admin" }),
    ).not.toThrow();
    expect(() =>
      createInvite(member, hub.id, { email: `x-${run}@team.test`, role: "member" }),
    ).toThrow(ForbiddenError);
    expect(() =>
      createInvite(owner, hub.id, { email: "not-an-email", role: "member" }),
    ).toThrow(InputError);
    expect(() =>
      createInvite(owner, hub.id, { email: emails.newcomer, role: "owner" }),
    ).toThrow(InputError);
    expect(() =>
      createInvite(owner, hub.id, { email: emails.newcomer }),
    ).toThrow(InputError);
    expect(() =>
      createInvite(owner, hub.id, { email: emails.member.toUpperCase(), role: "member" }),
    ).toThrow(/already on this team/);
  });

  it("hides expired and accepted invites from the listing", () => {
    const { invite } = createInvite(owner, hub.id, {
      email: emails.newcomer,
      role: "member",
    });
    getDb()
      .prepare("UPDATE hub_invites SET expiresAt = ? WHERE id = ?")
      .run(Date.now() - 1000, invite.id);
    expect(listInvites(hub.id).map((item) => item.id)).not.toContain(invite.id);
  });

  it("revokes invites", () => {
    const { invite } = createInvite(owner, hub.id, {
      email: emails.newcomer,
      role: "member",
    });
    expect(() => revokeInvite(member, hub.id, invite.id)).toThrow(ForbiddenError);
    revokeInvite(admin, hub.id, invite.id);
    expect(listInvites(hub.id).map((item) => item.id)).not.toContain(invite.id);
    expect(() => revokeInvite(owner, hub.id, invite.id)).toThrow(NotFoundError);
  });
});

describe("acceptInvite", () => {
  it("adds the invited user with the invited role", () => {
    const { invite, token } = createInvite(owner, hub.id, {
      email: emails.newcomer,
      role: "member",
    });
    const result = acceptInvite(newcomer, token);
    expect(result).toEqual({ hubId: hub.id });
    const row = findMemberRow(newcomer.id);
    expect(row.role).toBe(invite.role);
    expect(listInvites(hub.id).map((item) => item.id)).not.toContain(invite.id);
    expect(() => acceptInvite(newcomer, token)).toThrow(/already used/);
  });

  it("matches emails case-insensitively", () => {
    const { token } = createInvite(owner, hub.id, {
      email: emails.newcomer.toUpperCase(),
      role: "member",
    });
    expect(acceptInvite(newcomer, token).hubId).toBe(hub.id);
  });

  it("rejects wrong users, unknown tokens, empty tokens and expired invites", () => {
    const { invite, token } = createInvite(owner, hub.id, {
      email: emails.newcomer,
      role: "member",
    });
    expect(() => acceptInvite(member, token)).toThrow(ForbiddenError);
    expect(() => acceptInvite(newcomer, "bogus")).toThrow(NotFoundError);
    expect(() => acceptInvite(newcomer, "")).toThrow(InputError);
    getDb()
      .prepare("UPDATE hub_invites SET expiresAt = ? WHERE id = ?")
      .run(Date.now() - 1000, invite.id);
    expect(() => acceptInvite(newcomer, token)).toThrow(/expired/);
  });

  it("notifies owners and admins except the joiner", () => {
    const adminJoiner = createUser(undefined, `admin2-${run}@team.test`);
    const { token } = createInvite(owner, hub.id, {
      email: adminJoiner.email,
      role: "admin",
    });
    acceptInvite(adminJoiner, token);
    const notifications = getDb()
      .prepare(
        "SELECT userId, type, title FROM notifications WHERE hubId = ? AND type = 'team_joined'",
      )
      .all(hub.id) as Array<{ userId: string; type: string; title: string }>;
    const recipients = notifications.map((item) => item.userId).sort();
    expect(recipients).toEqual([owner.id, admin.id].sort());
    expect(notifications[0].title).toContain(`admin2-${run}@team.test`);
  });
});

describe("removeMember", () => {
  it("removes access, revokes keys and notifies staff", async () => {
    const server = await createServer(hub.id, {
      name: "Shared",
      transport: "http",
      url: "https://shared.example.com/mcp",
    });
    setServerAccess(owner.id, hub, server.id, member.id, true);
    const { key } = createApiKey(member.id, hub.id, { label: "Member key" });
    const ownerKey = createApiKey(owner.id, hub.id, { label: "Owner key" });
    const memberRow = findMemberRow(member.id);
    removeMember(owner, hub.id, memberRow.id);
    expect(findMemberRow(member.id)).toBeUndefined();
    const access = getDb()
      .prepare("SELECT COUNT(*) AS count FROM server_access WHERE serverId = ?")
      .get(server.id) as { count: number };
    expect(access.count).toBe(0);
    const keys = getDb()
      .prepare("SELECT id, revokedAt FROM api_keys WHERE hubId = ?")
      .all(hub.id) as Array<{ id: string; revokedAt: number | null }>;
    expect(keys.find((item) => item.id === key.id)?.revokedAt).toBeTypeOf(
      "number",
    );
    expect(keys.find((item) => item.id === ownerKey.key.id)?.revokedAt).toBeNull();
    const notifications = getDb()
      .prepare(
        "SELECT userId, type FROM notifications WHERE hubId = ? AND type = 'team_removed'",
      )
      .all(hub.id) as Array<{ userId: string }>;
    expect(notifications.map((item) => item.userId)).toEqual([admin.id]);
  });

  it("enforces role hierarchy", () => {
    const ownerRow = findMemberRow(owner.id);
    const adminRow = findMemberRow(admin.id);
    const memberRow = findMemberRow(member.id);
    expect(() => removeMember(owner, hub.id, ownerRow.id)).toThrow(
      ForbiddenError,
    );
    expect(() => removeMember(admin, hub.id, adminRow.id)).toThrow(
      ForbiddenError,
    );
    expect(() => removeMember(member, hub.id, memberRow.id)).toThrow(
      ForbiddenError,
    );
    expect(() => removeMember(owner, hub.id, "missing")).toThrow(NotFoundError);
    expect(() => removeMember(owner, hub.id, memberRow.id)).not.toThrow();
  });
});

describe("changeRole", () => {
  it("lets only the owner change roles with validation and notification", () => {
    const memberRow = findMemberRow(member.id);
    expect(() =>
      changeRole(admin, hub.id, memberRow.id, "admin"),
    ).toThrow(ForbiddenError);
    expect(() =>
      changeRole(owner, hub.id, memberRow.id, "owner"),
    ).toThrow(InputError);
    expect(() =>
      changeRole(owner, hub.id, memberRow.id, "superuser"),
    ).toThrow(InputError);
    expect(() =>
      changeRole(owner, hub.id, findMemberRow(owner.id).id, "admin"),
    ).toThrow(ForbiddenError);
    expect(() => changeRole(owner, hub.id, "missing", "admin")).toThrow(
      NotFoundError,
    );
    changeRole(owner, hub.id, memberRow.id, "admin");
    expect(findMemberRow(member.id).role).toBe("admin");
    const notifications = getDb()
      .prepare(
        "SELECT userId, body FROM notifications WHERE hubId = ? AND type = 'team_role_changed'",
      )
      .all(hub.id) as Array<{ userId: string; body: string }>;
    expect(notifications.map((item) => item.userId).sort()).toEqual(
      [admin.id, member.id].sort(),
    );
    expect(notifications[0].body).toContain("admin");
  });
});
