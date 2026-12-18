import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApiKey } from "@/lib/keys";
import { getDb, type Hub } from "@/lib/db";
import { ForbiddenError, InputError, NotFoundError } from "@/lib/errors";
import { createServer } from "@/lib/servers";
import { createHubFile, createMapping } from "@/lib/files";
import { createNotification } from "@/lib/notifications";
import { logEvent } from "@/lib/logs";
import { addMember, createUser } from "./helpers";

const cookieJar = vi.hoisted(() => ({
  store: new Map<string, string>(),
  sets: [] as Array<{ name: string; value: string }>,
  deletes: [] as string[],
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = cookieJar.store.get(name);
      return value === undefined ? undefined : { name, value };
    },
    set: (name: string, value: string) => {
      cookieJar.store.set(name, value);
      cookieJar.sets.push({ name, value });
    },
    delete: (name: string) => {
      cookieJar.store.delete(name);
      cookieJar.deletes.push(name);
    },
  }),
}));

const {
  HUB_COOKIE,
  createHub,
  deleteHub,
  getActiveHub,
  getHubForUser,
  getHubRole,
  getOrCreateHub,
  listHubs,
  renameHub,
  setActiveHub,
} = await import("@/lib/hubs");

let owner: { id: string };
let admin: { id: string };
let member: { id: string };
let stranger: { id: string };
let personal: Hub;

beforeEach(async () => {
  cookieJar.store.clear();
  cookieJar.sets.length = 0;
  cookieJar.deletes.length = 0;
  owner = createUser();
  admin = createUser();
  member = createUser();
  stranger = createUser();
  personal = getOrCreateHub(owner.id);
});

describe("getOrCreateHub / listHubs", () => {
  it("creates a single Personal hub and lists it with memberships", () => {
    expect(personal.name).toBe("Personal");
    expect(getOrCreateHub(owner.id).id).toBe(personal.id);
    const work = createHub(owner.id, "Work");
    expect(listHubs(owner.id).map((hub) => hub.id)).toEqual([
      personal.id,
      work.id,
    ]);
    addMember(work, member.id, "member");
    expect(listHubs(member.id).map((hub) => hub.id)).toEqual([work.id]);
  });

  it("adds the creator as owner member", () => {
    const row = getDb()
      .prepare("SELECT role FROM hub_members WHERE hubId = ? AND userId = ?")
      .get(personal.id, owner.id) as { role: string };
    expect(row.role).toBe("owner");
  });
});

describe("getHubForUser / getHubRole", () => {
  it("resolves direct owners and invited members", () => {
    expect(getHubForUser(owner.id, personal.id)?.id).toBe(personal.id);
    expect(getHubForUser(stranger.id, personal.id)).toBeUndefined();
    expect(getHubRole(owner.id, personal)).toBe("owner");
    addMember(personal, admin.id, "admin");
    addMember(personal, member.id, "member");
    expect(getHubRole(admin.id, personal)).toBe("admin");
    expect(getHubRole(member.id, personal)).toBe("member");
    expect(getHubRole(stranger.id, personal)).toBeUndefined();
  });

  it("treats the original hub.userId as owner even without a membership row", () => {
    getDb()
      .prepare("DELETE FROM hub_members WHERE hubId = ? AND userId = ?")
      .run(personal.id, owner.id);
    expect(getHubRole(owner.id, personal)).toBe("owner");
  });
});

describe("getActiveHub / setActiveHub", () => {
  it("defaults to the first hub when no cookie is set", async () => {
    const second = createHub(owner.id, "Second");
    const active = await getActiveHub(owner.id);
    expect(active.id).toBe(personal.id);
    cookieJar.store.set(HUB_COOKIE, "missing-hub");
    expect((await getActiveHub(owner.id)).id).toBe(personal.id);
    cookieJar.store.set(HUB_COOKIE, second.id);
    expect((await getActiveHub(owner.id)).id).toBe(second.id);
  });

  it("creates a hub for brand new users", async () => {
    const fresh = createUser();
    const hub = await getActiveHub(fresh.id);
    expect(hub.name).toBe("Personal");
    expect(hub.userId).toBe(fresh.id);
  });

  it("sets the cookie for valid members only", async () => {
    const second = createHub(owner.id, "Second");
    await setActiveHub(owner.id, second.id);
    expect(cookieJar.store.get(HUB_COOKIE)).toBe(second.id);
    expect(cookieJar.sets[cookieJar.sets.length - 1]).toEqual({
      name: HUB_COOKIE,
      value: second.id,
    });
    await expect(setActiveHub(stranger.id, second.id)).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(setActiveHub(owner.id, "")).rejects.toBeInstanceOf(InputError);
    await expect(setActiveHub(owner.id, 5)).rejects.toBeInstanceOf(InputError);
  });
});

describe("createHub / renameHub", () => {
  it("validates names and uniqueness case-insensitively", () => {
    expect(() => createHub(owner.id, "")).toThrow(InputError);
    expect(() => createHub(owner.id, "   ")).toThrow(InputError);
    expect(() => createHub(owner.id, 5)).toThrow(InputError);
    expect(() => createHub(owner.id, "x".repeat(61))).toThrow(InputError);
    expect(() => createHub(owner.id, "personal")).toThrow(/already exists/);
    expect(createHub(owner.id, "x".repeat(60)).name).toHaveLength(60);
  });

  it("renames with role checks, name checks and logs", async () => {
    addMember(personal, admin.id, "admin");
    addMember(personal, member.id, "member");
    expect(renameHub(owner.id, personal.id, "Renamed").name).toBe("Renamed");
    expect(renameHub(owner.id, personal.id, "Renamed").name).toBe("Renamed");
    expect(renameHub(admin.id, personal.id, "Admin Renamed").name).toBe(
      "Admin Renamed",
    );
    expect(() => renameHub(member.id, personal.id, "Nope")).toThrow(
      ForbiddenError,
    );
    expect(() => renameHub(stranger.id, personal.id, "Nope")).toThrow(
      NotFoundError,
    );
    expect(() => renameHub(owner.id, "missing", "Nope")).toThrow(NotFoundError);
    expect(() => renameHub(owner.id, personal.id, "")).toThrow(InputError);
    const other = createHub(owner.id, "Other");
    expect(() => renameHub(owner.id, personal.id, "other")).toThrow(
      /already exists/,
    );
    expect(renameHub(owner.id, other.id, "Brand New").name).toBe("Brand New");
    const logs = getDb()
      .prepare(
        "SELECT COUNT(*) AS count FROM logs WHERE hubId = ? AND event = 'hub_renamed'",
      )
      .get(personal.id) as { count: number };
    expect(logs.count).toBe(2);
  });
});

describe("deleteHub", () => {
  it("requires ownership and exact confirmation", async () => {
    addMember(personal, admin.id, "admin");
    const other = createHub(owner.id, "Other");
    await expect(deleteHub(admin.id, personal.id, "Personal")).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(deleteHub(owner.id, personal.id, "personal")).rejects.toBeInstanceOf(
      InputError,
    );
    await expect(deleteHub(owner.id, personal.id, "")).rejects.toBeInstanceOf(
      InputError,
    );
    await expect(deleteHub(owner.id, "missing", "x")).rejects.toBeInstanceOf(
      NotFoundError,
    );
    expect(getHubForUser(owner.id, personal.id)).toBeTruthy();
    expect(other.id).toBeTruthy();
  });

  it("refuses to delete the owner's last hub", async () => {
    const solo = createHub(stranger.id, "Solo");
    await expect(deleteHub(stranger.id, solo.id, "Solo")).rejects.toThrow(
      /at least one hub/,
    );
    createHub(owner.id, "Backup");
    await expect(deleteHub(owner.id, personal.id, "Personal")).resolves.toBeUndefined();
  });

  it("cascades related rows and clears the active cookie", async () => {
    const doomed = createHub(owner.id, "Doomed");
    const keep = createHub(owner.id, "Keep");
    addMember(doomed, member.id, "member");
    const server = await createServer(doomed.id, {
      name: "Cascade Server",
      transport: "stdio",
      command: "node",
      env: { TOKEN: "secret" },
    });
    const file = createHubFile(doomed.id, {
      name: "config.json",
      contentBase64: Buffer.from("{}").toString("base64"),
    });
    createMapping(doomed.id, {
      serverId: server.id,
      fileId: file.id,
      envName: "CONFIG_FILE",
    });
    getDb()
      .prepare(
        "INSERT INTO server_tools (id, serverId, name, inputSchemaJson, hash, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .run("tool-1", server.id, "echo", "{}", "h", Date.now(), Date.now());
    getDb()
      .prepare(
        "INSERT INTO server_primitives (id, serverId, kind, name, payloadJson, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .run("prim-1", server.id, "prompt", "p", "{}", Date.now(), Date.now());
    getDb()
      .prepare(
        "INSERT INTO oauth_flows (state, hubId, serverId, createdAt) VALUES (?, ?, ?, ?)",
      )
      .run("state-1", doomed.id, server.id, Date.now());
    getDb()
      .prepare(
        "INSERT INTO server_access (id, hubId, serverId, userId, createdAt) VALUES (?, ?, ?, ?, ?)",
      )
      .run("access-1", doomed.id, server.id, member.id, Date.now());
    getDb()
      .prepare(
        "INSERT INTO provider_keys (id, hubId, provider, keyEnc, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run("pk-1", doomed.id, "anthropic", "enc", Date.now(), Date.now());
    getDb()
      .prepare(
        "INSERT INTO hub_invites (id, hubId, email, role, tokenHash, invitedBy, expiresAt, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .run("inv-1", doomed.id, "x@y.z", "member", "th", owner.id, Date.now() + 1000, Date.now());
    getDb()
      .prepare(
        "INSERT INTO hub_shares (id, hubId, label, tokenHash, createdBy, createdAt) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run("share-1", doomed.id, "lbl", "sh", owner.id, Date.now());
    createApiKey(owner.id, doomed.id, { label: "Doomed key" });
    createNotification({ userId: owner.id, hubId: doomed.id, type: "x", title: "doomed" });
    logEvent({ hubId: doomed.id, source: "auth", event: "doomed_event" });
    logEvent({ hubId: keep.id, source: "auth", event: "keep_event" });

    cookieJar.store.set(HUB_COOKIE, doomed.id);
    await deleteHub(owner.id, doomed.id, "Doomed");

    expect(getHubForUser(owner.id, doomed.id)).toBeUndefined();
    expect(getHubForUser(member.id, doomed.id)).toBeUndefined();
    expect(cookieJar.store.has(HUB_COOKIE)).toBe(false);
    expect(cookieJar.deletes).toContain(HUB_COOKIE);
    const tables = [
      "servers",
      "hub_files",
      "server_file_mappings",
      "oauth_flows",
      "server_access",
      "api_keys",
      "provider_keys",
      "hub_invites",
      "hub_shares",
      "hub_members",
      "notifications",
      "logs",
    ];
    for (const table of tables) {
      const row = getDb()
        .prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE hubId = ?`)
        .get(doomed.id) as { count: number };
      expect(row.count, `${table} should be empty`).toBe(0);
    }
    expect(
      getDb()
        .prepare("SELECT COUNT(*) AS count FROM server_tools WHERE serverId = ?")
        .get(server.id),
    ).toEqual({ count: 0 });
    expect(
      getDb()
        .prepare("SELECT COUNT(*) AS count FROM server_primitives WHERE serverId = ?")
        .get(server.id),
    ).toEqual({ count: 0 });
    expect(getDb().prepare("SELECT 1 FROM servers WHERE id = ?").get(server.id)).toBeUndefined();
    const keepLogs = getDb()
      .prepare("SELECT COUNT(*) AS count FROM logs WHERE hubId = ?")
      .get(keep.id) as { count: number };
    expect(keepLogs.count).toBe(1);
    const deletion = getDb()
      .prepare(
        "SELECT COUNT(*) AS count FROM logs WHERE hubId IS NULL AND event = 'hub_deleted' AND message LIKE ?",
      )
      .get("%Doomed%") as { count: number };
    expect(deletion.count).toBe(1);
  });

  it("leaves the active cookie alone when deleting a different hub", async () => {
    const other = createHub(owner.id, "Other");
    cookieJar.store.set(HUB_COOKIE, personal.id);
    await deleteHub(owner.id, other.id, "Other");
    expect(cookieJar.store.get(HUB_COOKIE)).toBe(personal.id);
  });
});
