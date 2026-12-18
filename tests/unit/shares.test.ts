import { beforeEach, describe, expect, it } from "vitest";
import { sha256Hex } from "@/lib/crypto";
import { getDb, type Hub } from "@/lib/db";
import { ForbiddenError, InputError, NotFoundError } from "@/lib/errors";
import { createHub } from "@/lib/hubs";
import { createServer, deleteServer } from "@/lib/servers";
import {
  createShare,
  listShares,
  resolveShare,
  revokeShare,
} from "@/lib/shares";
import { addMember, createUser } from "./helpers";

let owner: { id: string };
let member: { id: string };
let admin: { id: string };
let hub: Hub;

beforeEach(() => {
  owner = createUser();
  member = createUser();
  admin = createUser();
  hub = createHub(owner.id, "Shares Hub");
  addMember(hub, member.id, "member");
  addMember(hub, admin.id, "admin");
});

describe("createShare", () => {
  it("creates a hub-scoped share that can be resolved by token", () => {
    const { share, token } = createShare(owner.id, hub, undefined);
    expect(share.scope).toBe("hub");
    expect(share.serverId).toBeNull();
    expect(share.serverName).toBeNull();
    expect(share.label).toBe(`${hub.name} (hub)`);
    expect(share.revokedAt).toBeNull();
    expect(token.length).toBeGreaterThan(20);

    const row = getDb()
      .prepare("SELECT tokenHash FROM hub_shares WHERE id = ?")
      .get(share.id) as { tokenHash: string };
    expect(row.tokenHash).toBe(sha256Hex(token));
    expect(row.tokenHash).not.toBe(token);

    const resolved = resolveShare(token);
    expect(resolved?.share.id).toBe(share.id);
    expect(resolved?.hub.id).toBe(hub.id);
    expect(resolved?.server).toBeNull();
  });

  it("creates a server-scoped share for servers in the same hub", async () => {
    const server = await createServer(hub.id, {
      name: "GitHub",
      transport: "http",
      url: "https://mcp.github.com/mcp",
    });
    const { share, token } = createShare(admin.id, hub, server.id);
    expect(share.scope).toBe("server");
    expect(share.serverId).toBe(server.id);
    expect(share.serverName).toBe("GitHub");
    expect(share.label).toBe("GitHub (server)");
    const resolved = resolveShare(token);
    expect(resolved?.server?.id).toBe(server.id);
  });

  it("rejects servers from another hub and invalid ids", async () => {
    const otherHub = createHub(owner.id, "Other Hub");
    const otherServer = await createServer(otherHub.id, {
      name: "Other",
      transport: "http",
      url: "https://other.example.com/mcp",
    });
    expect(() => createShare(owner.id, hub, otherServer.id)).toThrow(
      NotFoundError,
    );
    expect(() => createShare(owner.id, hub, 42)).toThrow(InputError);
    expect(() => createShare(owner.id, hub, {})).toThrow(InputError);
  });

  it("allows owners and admins but not members", () => {
    expect(() => createShare(member.id, hub, null)).toThrow(ForbiddenError);
    expect(() => createShare(createUser().id, hub, null)).toThrow(
      ForbiddenError,
    );
    expect(() => createShare(admin.id, hub, "")).not.toThrow();
    expect(() => createShare(owner.id, hub, "")).not.toThrow();
  });
});

describe("listShares", () => {
  it("lists shares newest first with scope and server names", async () => {
    const server = await createServer(hub.id, {
      name: "Linear",
      transport: "http",
      url: "https://mcp.linear.app/mcp",
    });
    const hubShare = createShare(owner.id, hub, null);
    const serverShare = createShare(owner.id, hub, server.id);
    getDb()
      .prepare("UPDATE hub_shares SET createdAt = ? WHERE id = ?")
      .run(hubShare.share.createdAt - 10, hubShare.share.id);
    const listed = listShares(hub.id);
    expect(listed.map((item) => item.id)).toEqual([
      serverShare.share.id,
      hubShare.share.id,
    ]);
    expect(listed[0]).toMatchObject({
      scope: "server",
      serverName: "Linear",
    });
    expect(listed[1]).toMatchObject({
      scope: "hub",
      serverName: null,
    });
  });
});

describe("revokeShare", () => {
  it("invalidates the token and is manager-only", () => {
    const { share, token } = createShare(owner.id, hub, null);
    expect(() => revokeShare(member.id, hub, share.id)).toThrow(ForbiddenError);
    revokeShare(admin.id, hub, share.id);
    expect(resolveShare(token)).toBeNull();
    const listed = listShares(hub.id).find((item) => item.id === share.id);
    expect(listed?.revokedAt).toBeTypeOf("number");
    expect(() => revokeShare(owner.id, hub, share.id)).toThrow(NotFoundError);
    expect(() => revokeShare(owner.id, hub, "missing")).toThrow(NotFoundError);
  });
});

describe("resolveShare", () => {
  it("returns null for unknown and empty tokens", () => {
    expect(resolveShare("")).toBeNull();
    expect(resolveShare("nope")).toBeNull();
  });

  it("returns null when the shared server has been deleted", async () => {
    const server = await createServer(hub.id, {
      name: "Temp",
      transport: "http",
      url: "https://temp.example.com/mcp",
    });
    const { token } = createShare(owner.id, hub, server.id);
    await deleteServer(hub.id, server.id);
    expect(resolveShare(token)).toBeNull();
  });

  it("returns null when the hub no longer exists", () => {
    const { token } = createShare(owner.id, hub, null);
    getDb().prepare("DELETE FROM hubs WHERE id = ?").run(hub.id);
    expect(resolveShare(token)).toBeNull();
  });
});
