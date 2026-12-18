import { beforeEach, describe, expect, it } from "vitest";
import { getDb, type Hub } from "@/lib/db";
import { InputError } from "@/lib/errors";
import { createHub } from "@/lib/hubs";
import { createNotification, listNotifications, markAllNotificationsRead, markNotificationRead, notifyHubStaff, unreadNotificationCount } from "@/lib/notifications";
import { catalogCallCounts, catalogRatings, saveRating } from "@/lib/ratings";
import { createServer } from "@/lib/servers";
import { logEvent, listLogs } from "@/lib/logs";
import { addMember, createUser } from "./helpers";

let owner: { id: string };
let admin: { id: string };
let member: { id: string };
let outsider: { id: string };
let hub: Hub;

beforeEach(() => {
  owner = createUser();
  admin = createUser();
  member = createUser();
  outsider = createUser();
  hub = createHub(owner.id, "Ratings Hub");
  addMember(hub, admin.id, "admin");
  addMember(hub, member.id, "member");
});

describe("saveRating / catalogRatings", () => {
  it("requires a known catalog id and a rating from 1 to 5", () => {
    expect(() => saveRating(owner.id, "", 5)).toThrow(InputError);
    expect(() => saveRating(owner.id, 42, 5)).toThrow(InputError);
    expect(() => saveRating(owner.id, "not-a-real-catalog-id", 5)).toThrow(
      /Unknown catalog id/,
    );
    for (const rating of [0, 6, -1, NaN, "abc", null, undefined]) {
      expect(() => saveRating(owner.id, "github", rating)).toThrow(
        /between 1 and 5/,
      );
    }
  });

  it("creates, updates and averages ratings per catalog entry", () => {
    const first = saveRating(owner.id, "github", 5);
    expect(first).toEqual({ average: 5, count: 1, mine: 5 });
    const second = saveRating(admin.id, "github", "3");
    expect(second).toEqual({ average: 4, count: 2, mine: 3 });
    const updated = saveRating(owner.id, "github", 1);
    expect(updated).toEqual({ average: 2, count: 2, mine: 1 });
    saveRating(owner.id, "slack", 4.6);
    const all = catalogRatings(owner.id);
    expect(all.github).toEqual({ average: 2, count: 2, mine: 1 });
    expect(all.slack).toEqual({ average: 5, count: 1, mine: 5 });
    const asAdmin = catalogRatings(admin.id);
    expect(asAdmin.github.mine).toBe(3);
    expect(asAdmin.slack).toEqual({ average: 5, count: 1, mine: null });
    expect(catalogRatings(outsider.id)).toEqual({
      github: { average: 2, count: 2, mine: null },
      slack: { average: 5, count: 1, mine: null },
    });
  });
});

describe("catalogCallCounts", () => {
  it("aggregates tool calls into day, week and month windows", async () => {
    const catalogServer = await createServer(hub.id, {
      name: "GitHub",
      transport: "http",
      url: "https://mcp.github.com/mcp",
      catalogId: "github",
    });
    const urlServer = await createServer(hub.id, {
      name: "Custom",
      transport: "http",
      url: "https://custom.example.com/mcp",
    });
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const insertLog = (
      serverId: string | null,
      event: string,
      createdAt: number,
    ) => {
      getDb()
        .prepare(
          "INSERT INTO logs (hubId, level, source, serverId, event, createdAt) VALUES (?, 'info', 'gateway', ?, ?, ?)",
        )
        .run(hub.id, serverId, event, createdAt);
    };
    insertLog(catalogServer.id, "tool_call", now - 60_000);
    insertLog(catalogServer.id, "tool_call", now - 2 * day);
    insertLog(catalogServer.id, "tool_call", now - 10 * day);
    insertLog(catalogServer.id, "tool_call", now - 40 * day);
    insertLog(catalogServer.id, "tool_call_failed", now - 60_000);
    insertLog(urlServer.id, "tool_call", now - 60_000);
    insertLog(null, "tool_call", now - 60_000);

    const counts = catalogCallCounts();
    expect(counts.github).toEqual({ day: 1, week: 2, month: 3 });
    expect(counts["https://custom.example.com/mcp"]).toEqual({
      day: 1,
      week: 1,
      month: 1,
    });
  });
});

describe("notifications", () => {
  it("creates, lists, marks and counts notifications per user", () => {
    createNotification({
      userId: owner.id,
      hubId: hub.id,
      type: "one",
      title: "First",
      body: "Body",
      link: "/teams",
    });
    createNotification({ userId: owner.id, type: "two", title: "Second" });
    createNotification({ userId: member.id, type: "other", title: "Other user" });
    expect(unreadNotificationCount(owner.id)).toBe(2);
    const listed = listNotifications(owner.id);
    expect(listed).toHaveLength(2);
    expect(listed.map((item) => item.title)).toEqual(["Second", "First"]);
    expect(listNotifications(owner.id, 1)).toHaveLength(1);
    expect(listNotifications(owner.id, 0)).toHaveLength(1);
    expect(listNotifications(owner.id, 9999)).toHaveLength(2);

    markNotificationRead(member.id, listed[0].id);
    expect(unreadNotificationCount(owner.id)).toBe(2);
    markNotificationRead(owner.id, listed[1].id);
    expect(unreadNotificationCount(owner.id)).toBe(1);
    markAllNotificationsRead(owner.id);
    expect(unreadNotificationCount(owner.id)).toBe(0);
    expect(
      listNotifications(owner.id).every((item) => item.readAt !== null),
    ).toBe(true);
    expect(unreadNotificationCount(member.id)).toBe(1);
  });

  it("notifies staff excluding the given user", () => {
    notifyHubStaff(hub.id, member.id, {
      type: "team_event",
      title: "Something happened",
      body: "Details",
      link: "/teams",
    });
    const owners = listNotifications(owner.id);
    const admins = listNotifications(admin.id);
    expect(owners).toHaveLength(1);
    expect(admins).toHaveLength(1);
    expect(owners[0]).toMatchObject({
      hubId: hub.id,
      type: "team_event",
      title: "Something happened",
      body: "Details",
      link: "/teams",
    });
    expect(listNotifications(member.id)).toHaveLength(0);
    expect(listNotifications(outsider.id)).toHaveLength(0);
  });
});

describe("logs", () => {
  it("truncates long messages and stores stable meta", () => {
    logEvent({
      hubId: hub.id,
      source: "server",
      event: "example",
      message: "m".repeat(1500),
      meta: { b: 1, a: 2, skipped: undefined },
      durationMs: 42,
    });
    const log = listLogs(hub.id)[0];
    expect(log.message).toBe(`${"m".repeat(1000)}…`);
    expect(log.level).toBe("info");
    expect(log.meta).toEqual({ a: 2, b: 1 });
    expect(log.durationMs).toBe(42);
    expect(log.hubId).toBe(hub.id);
  });

  it("filters by level, source and accessible server ids", async () => {
    const serverA = await createServer(hub.id, { name: "A", command: "node" });
    const serverB = await createServer(hub.id, { name: "B", command: "node" });
    const otherHub = createHub(owner.id, "Other Logs Hub");
    const base = Date.now();
    const insert = (
      serverId: string | null,
      level: string,
      source: string,
      metaJson: string | null,
      createdAt: number,
      hubId: string | null = hub.id,
      event = "evt",
    ) =>
      getDb()
        .prepare(
          "INSERT INTO logs (hubId, level, source, serverId, event, metaJson, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?)",
        )
        .run(hubId, level, source, serverId, event, metaJson, createdAt);
    insert(serverA.id, "info", "gateway", '{"ok":true}', base - 3);
    insert(serverB.id, "error", "playground", "not-json", base - 2);
    insert(null, "warn", "gateway", null, base - 1);
    insert(serverA.id, "error", "gateway", null, base, otherHub.id);
    getDb().prepare("DELETE FROM logs WHERE hubId = ?").run(hub.id);
    insert(serverA.id, "info", "gateway", '{"ok":true}', base - 3);
    insert(serverB.id, "error", "playground", "not-json", base - 2);
    insert(null, "warn", "gateway", null, base - 1);

    const all = listLogs(hub.id);
    expect(all).toHaveLength(3);
    expect(all[0].level).toBe("warn");
    expect(all[1].meta).toBe("not-json");
    expect(all[2].meta).toEqual({ ok: true });

    expect(listLogs(hub.id, { level: "error" })).toHaveLength(1);
    expect(listLogs(hub.id, { source: "gateway" })).toHaveLength(2);
    expect(
      listLogs(hub.id, { serverIds: new Set([serverA.id]) }).map((item) => item.level),
    ).toEqual(["warn", "info"]);
    expect(
      listLogs(hub.id, { serverIds: new Set() }).map((item) => item.level),
    ).toEqual(["warn"]);
    expect(listLogs(hub.id, { limit: 2 })).toHaveLength(2);
    expect(listLogs(hub.id, { limit: 0 })).toHaveLength(1);
    expect(listLogs(otherHub.id)).toHaveLength(1);
  });

  it("never throws when logging fails", () => {
    expect(() =>
      logEvent({ hubId: hub.id, source: "gateway", event: "x" }),
    ).not.toThrow();
  });
});
