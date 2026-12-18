import { beforeEach, describe, expect, it } from "vitest";
import {
  accessibleServerIds,
  canAccessServer,
  canKeyAccessServer,
  isHubManager,
  listServerAccessUserIds,
  requireHubManager,
  requireServerAccess,
  setServerAccess,
} from "@/lib/access";
import { getDb, type ApiKeyRow, type Hub } from "@/lib/db";
import { ForbiddenError, InputError, NotFoundError } from "@/lib/errors";
import { createApiKey } from "@/lib/keys";
import { createHub } from "@/lib/hubs";
import { createServer } from "@/lib/servers";
import { addMember, createUser } from "./helpers";

let owner: { id: string };
let admin: { id: string };
let member: { id: string };
let otherMember: { id: string };
let stranger: { id: string };
let hub: Hub;
let serverA: { id: string };
let serverB: { id: string };

beforeEach(async () => {
  owner = createUser();
  admin = createUser();
  member = createUser();
  otherMember = createUser();
  stranger = createUser();
  hub = createHub(owner.id, "Access Hub");
  addMember(hub, admin.id, "admin");
  addMember(hub, member.id, "member");
  addMember(hub, otherMember.id, "member");
  serverA = await createServer(hub.id, {
    name: "Server A",
    transport: "http",
    url: "https://a.example.com/mcp",
  });
  serverB = await createServer(hub.id, {
    name: "Server B",
    transport: "http",
    url: "https://b.example.com/mcp",
  });
});

describe("role helpers", () => {
  it("classifies managers", () => {
    expect(isHubManager("owner")).toBe(true);
    expect(isHubManager("admin")).toBe(true);
    expect(isHubManager("member")).toBe(false);
    expect(isHubManager(undefined)).toBe(false);
  });

  it("requires a manager role", () => {
    expect(requireHubManager(owner.id, hub)).toBe("owner");
    expect(requireHubManager(admin.id, hub)).toBe("admin");
    expect(() => requireHubManager(member.id, hub)).toThrow(ForbiddenError);
    expect(() => requireHubManager(stranger.id, hub)).toThrow(ForbiddenError);
  });
});

describe("server visibility", () => {
  it("gives managers unrestricted access", () => {
    expect(accessibleServerIds(owner.id, hub)).toBeNull();
    expect(accessibleServerIds(admin.id, hub)).toBeNull();
    expect(canAccessServer(owner.id, hub, serverA.id)).toBe(true);
    expect(canAccessServer(admin.id, hub, serverB.id)).toBe(true);
    expect(() => requireServerAccess(owner.id, hub, serverA.id)).not.toThrow();
  });

  it("limits members to explicitly granted servers", () => {
    expect(accessibleServerIds(member.id, hub)).toEqual(new Set());
    expect(canAccessServer(member.id, hub, serverA.id)).toBe(false);
    expect(() => requireServerAccess(member.id, hub, serverA.id)).toThrow(
      NotFoundError,
    );
    setServerAccess(owner.id, hub, serverA.id, member.id, true);
    expect(accessibleServerIds(member.id, hub)).toEqual(new Set([serverA.id]));
    expect(canAccessServer(member.id, hub, serverA.id)).toBe(true);
    expect(canAccessServer(member.id, hub, serverB.id)).toBe(false);
    expect(accessibleServerIds(otherMember.id, hub)).toEqual(new Set());
    expect(() => requireServerAccess(member.id, hub, serverA.id)).not.toThrow();
  });

  it("gives non-members nothing", () => {
    expect(accessibleServerIds(stranger.id, hub)).toEqual(new Set());
    expect(canAccessServer(stranger.id, hub, serverA.id)).toBe(false);
  });

  it("scopes grants to the hub", async () => {
    const hub2 = createHub(owner.id, "Other Hub");
    const otherServer = await createServer(hub2.id, {
      name: "Far",
      transport: "http",
      url: "https://far.example.com/mcp",
    });
    addMember(hub2, member.id, "member");
    setServerAccess(owner.id, hub2, otherServer.id, member.id, true);
    expect(accessibleServerIds(member.id, hub)).toEqual(new Set());
    expect(accessibleServerIds(member.id, hub2)).toEqual(
      new Set([otherServer.id]),
    );
  });
});

describe("setServerAccess", () => {
  it("grants and revokes with audit logs and idempotency", () => {
    setServerAccess(owner.id, hub, serverA.id, member.id, true);
    setServerAccess(owner.id, hub, serverA.id, member.id, true);
    expect(listServerAccessUserIds(serverA.id)).toEqual([member.id]);
    const grants = getDb()
      .prepare(
        "SELECT COUNT(*) AS count FROM logs WHERE hubId = ? AND event = 'server_access_granted'",
      )
      .get(hub.id) as { count: number };
    expect(grants.count).toBe(1);

    setServerAccess(admin.id, hub, serverA.id, member.id, false);
    setServerAccess(admin.id, hub, serverA.id, member.id, false);
    expect(listServerAccessUserIds(serverA.id)).toEqual([]);
    const revokes = getDb()
      .prepare(
        "SELECT COUNT(*) AS count FROM logs WHERE hubId = ? AND event = 'server_access_revoked'",
      )
      .get(hub.id) as { count: number };
    expect(revokes.count).toBe(1);
  });

  it("validates actor, member and payload", () => {
    expect(() =>
      setServerAccess(member.id, hub, serverA.id, otherMember.id, true),
    ).toThrow(ForbiddenError);
    expect(() =>
      setServerAccess(owner.id, hub, serverA.id, "", true),
    ).toThrow(InputError);
    expect(() =>
      setServerAccess(owner.id, hub, serverA.id, member.id, "yes"),
    ).toThrow(InputError);
    expect(() =>
      setServerAccess(owner.id, hub, "missing", member.id, true),
    ).toThrow(NotFoundError);
    expect(() =>
      setServerAccess(owner.id, hub, serverA.id, stranger.id, true),
    ).toThrow(NotFoundError);
    expect(() =>
      setServerAccess(owner.id, hub, serverA.id, admin.id, true),
    ).toThrow(InputError);
    expect(() =>
      setServerAccess(owner.id, hub, serverA.id, owner.id, true),
    ).toThrow(InputError);
  });
});

describe("key access", () => {
  it("follows the key creator's access", async () => {
    setServerAccess(owner.id, hub, serverA.id, member.id, true);
    const memberKey = createApiKey(member.id, hub.id, { label: "Member key" });
    const ownerKey = createApiKey(owner.id, hub.id, { label: "Owner key" });
    const db = getDb();
    const memberRow = db
      .prepare("SELECT * FROM api_keys WHERE id = ?")
      .get(memberKey.key.id) as ApiKeyRow;
    const ownerRow = db
      .prepare("SELECT * FROM api_keys WHERE id = ?")
      .get(ownerKey.key.id) as ApiKeyRow;
    expect(canKeyAccessServer(memberRow, hub, serverA.id)).toBe(true);
    expect(canKeyAccessServer(memberRow, hub, serverB.id)).toBe(false);
    expect(canKeyAccessServer(ownerRow, hub, serverA.id)).toBe(true);
    expect(canKeyAccessServer(ownerRow, hub, serverB.id)).toBe(true);
  });

  it("treats keys without a creator as owned by the hub owner", () => {
    const legacy = {
      id: "legacy",
      hubId: hub.id,
      createdBy: null,
    } as ApiKeyRow;
    expect(canKeyAccessServer(legacy, hub, serverB.id)).toBe(true);
    const outsiderKey = {
      id: "outsider",
      hubId: hub.id,
      createdBy: stranger.id,
    } as ApiKeyRow;
    expect(canKeyAccessServer(outsiderKey, hub, serverB.id)).toBe(false);
  });
});
