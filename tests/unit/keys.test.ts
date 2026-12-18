import { beforeEach, describe, expect, it } from "vitest";
import { sha256Hex } from "@/lib/crypto";
import { getDb, type Hub } from "@/lib/db";
import { ForbiddenError, InputError, NotFoundError } from "@/lib/errors";
import { createHub } from "@/lib/hubs";
import {
  authenticateApiKey,
  createApiKey,
  listApiKeys,
  revokeApiKey,
  rotateApiKey,
  serializeApiKey,
  updateApiKey,
} from "@/lib/keys";
import { addMember, createUser } from "./helpers";

let owner: { id: string; email: string; name: string };
let member: { id: string; email: string; name: string };
let admin: { id: string; email: string; name: string };
let outsider: { id: string; email: string; name: string };
let hub: Hub;
let hub2: Hub;

beforeEach(() => {
  owner = createUser();
  member = createUser();
  admin = createUser();
  outsider = createUser();
  hub = createHub(owner.id, "Keys Hub");
  hub2 = createHub(owner.id, "Keys Hub Two");
  addMember(hub, member.id, "member");
  addMember(hub, admin.id, "admin");
});

describe("createApiKey", () => {
  it("returns the secret once and stores only its hash", () => {
    const { key, secret } = createApiKey(owner.id, hub.id, {
      label: "  Laptop key  ",
    });
    expect(secret.startsWith("mcport_")).toBe(true);
    expect(key.label).toBe("Laptop key");
    expect(key.last4).toBe(secret.slice(-4));
    expect(key.prefix).toBe(secret.slice(0, 10));
    expect(key.revokedAt).toBeNull();
    expect("keyHash" in key).toBe(false);
    expect("secret" in key).toBe(false);
    const row = getDb()
      .prepare("SELECT * FROM api_keys WHERE id = ?")
      .get(key.id) as { keyHash: string; keyHash2?: string };
    expect(row.keyHash).toBe(sha256Hex(secret));
    expect(row.keyHash).not.toBe(secret);
    const raw = getDb()
      .prepare("SELECT * FROM api_keys WHERE id = ?")
      .get(key.id) as Record<string, unknown>;
    expect(Object.values(raw)).not.toContain(secret);
  });

  it("validates and truncates labels", () => {
    expect(() => createApiKey(owner.id, hub.id, {})).toThrow(InputError);
    expect(() => createApiKey(owner.id, hub.id, { label: "   " })).toThrow(
      InputError,
    );
    expect(() => createApiKey(owner.id, hub.id, { name: "" })).toThrow(
      InputError,
    );
    const long = createApiKey(owner.id, hub.id, { label: "x".repeat(200) });
    expect(long.key.label).toHaveLength(80);
    const byName = createApiKey(owner.id, hub.id, { name: "Alias name" });
    expect(byName.key.label).toBe("Alias name");
  });

  it("writes an audit log entry", () => {
    createApiKey(owner.id, hub.id, { label: "Audited" });
    const log = getDb()
      .prepare(
        "SELECT * FROM logs WHERE hubId = ? AND event = 'api_key_created' ORDER BY id DESC",
      )
      .get(hub.id) as { message: string };
    expect(log.message).toContain("Audited");
  });
});

describe("listing and serializing keys", () => {
  it("lists newest first and filters by creator", () => {
    const first = createApiKey(owner.id, hub.id, { label: "First" });
    const second = createApiKey(member.id, hub.id, { label: "Second" });
    expect(first.key.createdAt).toBeLessThanOrEqual(second.key.createdAt);
    const all = listApiKeys(hub.id);
    expect(all).toHaveLength(2);
    const mine = listApiKeys(hub.id, member.id);
    expect(mine.map((key) => key.id)).toEqual([second.key.id]);
    expect(listApiKeys(hub2.id)).toEqual([]);
  });

  it("never exposes the hash", () => {
    const { key } = createApiKey(owner.id, hub.id, { label: "Serialize" });
    const row = getDb()
      .prepare("SELECT * FROM api_keys WHERE id = ?")
      .get(key.id) as Parameters<typeof serializeApiKey>[0];
    const serialized = serializeApiKey(row) as Record<string, unknown>;
    expect(serialized).not.toHaveProperty("keyHash");
    expect(Object.keys(serialized).sort()).toEqual(
      [
        "createdAt",
        "id",
        "label",
        "last4",
        "lastUsedAt",
        "prefix",
        "revokedAt",
      ].sort(),
    );
  });
});

describe("updateApiKey", () => {
  it("lets members rename their own key but not others", () => {
    const own = createApiKey(member.id, hub.id, { label: "Mine" });
    const renamed = updateApiKey(member.id, hub.id, own.key.id, {
      label: "Renamed",
    });
    expect(renamed.label).toBe("Renamed");
    const others = createApiKey(owner.id, hub.id, { label: "Owner key" });
    expect(() =>
      updateApiKey(member.id, hub.id, others.key.id, { label: "Hijack" }),
    ).toThrow(ForbiddenError);
  });

  it("lets managers rename any key in the hub", () => {
    const key = createApiKey(member.id, hub.id, { label: "Member key" });
    expect(
      updateApiKey(admin.id, hub.id, key.key.id, { label: "Admin renamed" })
        .label,
    ).toBe("Admin renamed");
  });

  it("rejects empty labels and missing keys", () => {
    const key = createApiKey(owner.id, hub.id, { label: "Keep" });
    expect(() =>
      updateApiKey(owner.id, hub.id, key.key.id, { label: "  " }),
    ).toThrow(InputError);
    expect(() =>
      updateApiKey(owner.id, hub.id, "missing", { label: "x" }),
    ).toThrow(NotFoundError);
    expect(() =>
      updateApiKey(owner.id, hub2.id, key.key.id, { label: "x" }),
    ).toThrow(NotFoundError);
  });

  it("moves keys between hubs only for managers of both hubs", () => {
    const key = createApiKey(owner.id, hub.id, { label: "Movable" });
    expect(() =>
      updateApiKey(member.id, hub.id, key.key.id, { hubId: hub2.id }),
    ).toThrow(ForbiddenError);
    expect(() =>
      updateApiKey(owner.id, hub.id, key.key.id, { hubId: "missing-hub" }),
    ).toThrow(NotFoundError);

    const moved = updateApiKey(owner.id, hub.id, key.key.id, {
      label: "Moved key",
      hubId: hub2.id,
    });
    expect(moved.label).toBe("Moved key");
    expect(listApiKeys(hub.id).find((item) => item.id === key.key.id)).toBeUndefined();
    const target = listApiKeys(hub2.id);
    expect(target.map((item) => item.id)).toEqual([key.key.id]);
    const row = getDb()
      .prepare("SELECT hubId, createdBy FROM api_keys WHERE id = ?")
      .get(key.key.id) as { hubId: string; createdBy: string };
    expect(row.hubId).toBe(hub2.id);
    expect(row.createdBy).toBe(owner.id);
  });

  it("refuses to move a revoked key", () => {
    const key = createApiKey(owner.id, hub.id, { label: "Dead" });
    revokeApiKey(owner.id, hub, key.key.id);
    expect(() =>
      updateApiKey(owner.id, hub.id, key.key.id, { hubId: hub2.id }),
    ).toThrow(InputError);
  });
});

describe("rotating keys", () => {
  it("replaces the secret and invalidates the old one", () => {
    const created = createApiKey(owner.id, hub.id, { label: "Rotate me" });
    expect(authenticateApiKey(created.secret)?.key.id).toBe(created.key.id);
    const rotated = rotateApiKey(owner.id, hub, created.key.id);
    expect(rotated.secret).not.toBe(created.secret);
    expect(authenticateApiKey(created.secret)).toBeNull();
    const auth = authenticateApiKey(rotated.secret);
    expect(auth?.key.id).toBe(created.key.id);
    expect(auth?.hub.id).toBe(hub.id);
  });

  it("enforces ownership and revoked state", () => {
    const owners = createApiKey(owner.id, hub.id, { label: "Owner" });
    expect(() => rotateApiKey(member.id, hub, owners.key.id)).toThrow(
      ForbiddenError,
    );
    const mine = createApiKey(member.id, hub.id, { label: "Member" });
    expect(rotateApiKey(member.id, hub, mine.key.id).secret).toMatch(/^mcport_/);
    revokeApiKey(owner.id, hub, owners.key.id);
    expect(() => rotateApiKey(owner.id, hub, owners.key.id)).toThrow(InputError);
    expect(() => rotateApiKey(owner.id, hub, "missing")).toThrow(NotFoundError);
  });
});

describe("revoking and authenticating keys", () => {
  it("is idempotent and blocks authentication afterwards", () => {
    const { key, secret } = createApiKey(owner.id, hub.id, { label: "Revoke" });
    const first = revokeApiKey(owner.id, hub, key.id);
    expect(first.revokedAt).toBeTypeOf("number");
    expect(revokeApiKey(owner.id, hub, key.id).revokedAt).toBe(first.revokedAt);
    expect(authenticateApiKey(secret)).toBeNull();
    expect(() => revokeApiKey(member.id, hub, key.id)).toThrow(ForbiddenError);
    expect(() => revokeApiKey(owner.id, hub, "missing")).toThrow(NotFoundError);
  });

  it("updates lastUsedAt on successful authentication only", () => {
    const { key, secret } = createApiKey(owner.id, hub.id, { label: "Usage" });
    expect(authenticateApiKey("mcport_unknown")).toBeNull();
    const before = Date.now();
    const result = authenticateApiKey(secret);
    expect(result?.key.id).toBe(key.id);
    const row = getDb()
      .prepare("SELECT lastUsedAt FROM api_keys WHERE id = ?")
      .get(key.id) as { lastUsedAt: number };
    expect(row.lastUsedAt).toBeGreaterThanOrEqual(before);
  });

  it("returns null when the owning hub is gone", () => {
    const { key, secret } = createApiKey(outsider.id, hub2.id, {
      label: "Orphan",
    });
    getDb().prepare("DELETE FROM hubs WHERE id = ?").run(hub2.id);
    expect(authenticateApiKey(secret)).toBeNull();
    expect(key.id).toBeTruthy();
  });
});
