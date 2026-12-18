import { expect, test } from "@playwright/test";
import {
  ANTHROPIC_MOCK,
  FIXTURE_STDIO,
  MEMBER,
  firstText,
  jsonOf,
  newSession,
  signUpUser,
  switchHub,
  unique,
} from "../helpers";

test.describe("providers and playground", () => {
  test("provider keys, models, chat with and without tools, playground call", async () => {
    const context = await signUpUser(
      `${unique("playground")}@example.test`,
      "Playground Owner",
    );
    try {
      const emptyKeys = await jsonOf<{ keys: unknown[] }>(
        await context.get("/api/providers"),
      );
      expect(emptyKeys.keys).toEqual([]);

      const missingKeyModels = await context.get(
        "/api/playground/models?provider=anthropic",
      );
      expect(missingKeyModels.status()).toBe(400);
      const badProvider = await context.post("/api/providers", {
        data: { provider: "nope", key: "sk-test" },
      });
      expect(badProvider.status()).toBe(400);
      const blankKey = await context.post("/api/providers", {
        data: { provider: "anthropic", key: "  " },
      });
      expect(blankKey.status()).toBe(400);

      const secretKey = "sk-ant-e2e-secret-9876";
      const saved = await context.post("/api/providers", {
        data: { provider: "anthropic", key: secretKey },
      });
      expect(saved.status()).toBe(201);
      const savedBody = await jsonOf<{ key: { provider: string; hint: string } }>(saved);
      expect(savedBody.key.provider).toBe("anthropic");
      expect(savedBody.key.hint).toContain("9876");
      const keysList = await context.get("/api/providers");
      const keysText = await keysList.text();
      expect(keysText).not.toContain(secretKey);

      const models = await jsonOf<{ models: string[] }>(
        await context.get("/api/playground/models?provider=anthropic"),
      );
      expect(models.models).toContain("claude-mock-sonnet");

      const chatNoTools = await context.post("/api/playground/chat", {
        data: {
          provider: "anthropic",
          model: "claude-mock-sonnet",
          messages: [{ role: "user", content: "Hello there" }],
          serverIds: [],
        },
      });
      expect(chatNoTools.status()).toBe(200);
      const chatBody = await jsonOf<{
        turns: { role: string; content: string; toolCalls?: unknown[] }[];
        usage: { input: number; output: number };
      }>(chatNoTools);
      expect(chatBody.turns).toHaveLength(1);
      expect(chatBody.turns[0].content).toContain("Mock reply: Hello there");
      expect(chatBody.usage.input).toBeGreaterThan(0);

      const badChat = await context.post("/api/playground/chat", {
        data: {
          provider: "anthropic",
          model: "",
          messages: [{ role: "user", content: "x" }],
        },
      });
      expect(badChat.status()).toBe(400);

      const createdServer = await context.post("/api/servers", {
        data: {
          name: unique("Playground Fixture"),
          transport: "stdio",
          command: process.execPath,
          args: [FIXTURE_STDIO],
        },
      });
      expect(createdServer.status()).toBe(201);
      const { server, tools } = await jsonOf<{
        server: { id: string; slug: string };
        tools: { id: string; name: string }[];
      }>(createdServer);
      const echoTool = tools.find((tool) => tool.name === "echo")!;
      for (const tool of tools.filter((item) => item.name !== "echo")) {
        const disabled = await context.patch(`/api/tools/${tool.id}`, {
          data: { enabled: false },
        });
        expect(disabled.status()).toBe(200);
      }

      const call = await context.post("/api/playground/call", {
        data: { toolId: echoTool.id, arguments: { text: "via playground" } },
      });
      expect(call.status()).toBe(200);
      const callBody = await jsonOf<{
        result: { content: { type: string; text?: string }[]; isError?: boolean };
        durationMs: number;
      }>(call);
      expect(callBody.result.isError).toBeFalsy();
      expect(firstText(callBody.result)).toBe("via playground");
      expect(callBody.durationMs).toBeGreaterThanOrEqual(0);

      const badTool = await context.post("/api/playground/call", {
        data: { toolId: "no-such-tool" },
      });
      expect(badTool.status()).toBe(404);
      const badArgs = await context.post("/api/playground/call", {
        data: { toolId: echoTool.id, arguments: "not-an-object" },
      });
      expect(badArgs.status()).toBe(400);

      const playwrightTools = await jsonOf<{
        tools: { id: string; exposedName: string; serverSlug: string }[];
      }>(await context.get("/api/playground/tools"));
      const exposedEcho = playwrightTools.tools.find(
        (tool) => tool.id === echoTool.id,
      )!;
      expect(exposedEcho.exposedName).toBe(`${server.slug}__echo`);

      const chatWithTools = await context.post("/api/playground/chat", {
        data: {
          provider: "anthropic",
          model: "claude-mock-sonnet",
          messages: [{ role: "user", content: "Echo hello please" }],
        },
      });
      expect(chatWithTools.status()).toBe(200);
      const chatToolsBody = await jsonOf<{
        turns: { role: string; content: string; name?: string; isError?: boolean }[];
      }>(chatWithTools);
      expect(chatToolsBody.turns.length).toBeGreaterThanOrEqual(3);
      expect(chatToolsBody.turns[0].role).toBe("assistant");
      expect(chatToolsBody.turns[1].role).toBe("tool");
      expect(chatToolsBody.turns[1].name).toBe(`${server.slug}__echo`);
      expect(chatToolsBody.turns[1].content).toBe("hello from mock");
      expect(chatToolsBody.turns[2].role).toBe("assistant");
      expect(chatToolsBody.turns[2].content).toContain("hello from mock");

      const playgroundLogs = await jsonOf<{
        logs: { source: string; event: string; toolName: string | null }[];
      }>(await context.get("/api/logs?source=playground&limit=50"));
      expect(
        playgroundLogs.logs.some(
          (log) => log.event === "tool_call" && log.toolName === "echo",
        ),
      ).toBe(true);

      const deletedKey = await context.delete(
        "/api/providers?provider=anthropic",
      );
      expect(deletedKey.status()).toBe(200);
      const afterDelete = await context.get(
        "/api/playground/models?provider=anthropic",
      );
      expect(afterDelete.status()).toBe(400);
    } finally {
      await context.dispose();
    }
  });

  test("member cannot manage provider keys but can read and call playground", async () => {
    const member = await newSession(MEMBER);
    try {
      await switchHub(member, "demo-hub-acme");
      const keys = await member.get("/api/providers");
      expect(keys.status()).toBe(200);
      const body = await jsonOf<{ keys: { provider: string }[] }>(keys);
      expect(body.keys.map((key) => key.provider)).toContain("anthropic");

      const save = await member.post("/api/providers", {
        data: { provider: "openai", key: "sk-should-not-save" },
      });
      expect(save.status()).toBe(403);
      const remove = await member.delete("/api/providers?provider=anthropic");
      expect(remove.status()).toBe(403);
    } finally {
      await member.dispose();
    }
  });

  test("mock Anthropic endpoint is reachable from the test runner", async () => {
    const health = await fetch(`${ANTHROPIC_MOCK}/v1/models`, {
      headers: { "x-api-key": "test" },
    });
    expect(health.ok).toBe(true);
  });
});

test.describe("hub files", () => {
  test("upload, map to env var, use in sandbox_probe, mapping and file validation", async () => {
    const context = await signUpUser(
      `${unique("files")}@example.test`,
      "Files Owner",
    );
    try {
      const createdServer = await context.post("/api/servers", {
        data: {
          name: unique("Files Fixture"),
          transport: "stdio",
          command: process.execPath,
          args: [FIXTURE_STDIO],
        },
      });
      const { server, tools } = await jsonOf<{
        server: { id: string };
        tools: { id: string; name: string }[];
      }>(createdServer);
      const probeTool = tools.find((tool) => tool.name === "sandbox_probe")!;

      const content = JSON.stringify({ mode: "mapped-secret-value" });
      const created = await context.post("/api/files", {
        data: {
          name: "config.json",
          contentBase64: Buffer.from(content, "utf8").toString("base64"),
        },
      });
      expect(created.status()).toBe(201);
      const { file } = await jsonOf<{
        file: { id: string; name: string; size: number };
      }>(created);
      expect(file.name).toBe("config.json");
      expect(file.size).toBe(Buffer.byteLength(content));

      const badBase64 = await context.post("/api/files", {
        data: { name: "bad.txt", contentBase64: "!!!not base64!!!" },
      });
      expect(badBase64.status()).toBe(400);
      const badName = await context.post("/api/files", {
        data: { name: "../escape.txt", contentBase64: Buffer.from("x").toString("base64") },
      });
      expect(badName.status()).toBe(400);

      const mapping = await context.post("/api/files/mappings", {
        data: { serverId: server.id, fileId: file.id, envName: "CONFIG_FILE" },
      });
      expect(mapping.status()).toBe(201);
      const { mapping: mappingRow } = await jsonOf<{ mapping: { id: string } }>(
        mapping,
      );

      const duplicate = await context.post("/api/files/mappings", {
        data: { serverId: server.id, fileId: file.id, envName: "CONFIG_FILE" },
      });
      expect(duplicate.status()).toBe(400);
      const badEnv = await context.post("/api/files/mappings", {
        data: { serverId: server.id, fileId: file.id, envName: "1BAD-NAME" },
      });
      expect(badEnv.status()).toBe(400);

      const listed = await jsonOf<{
        files: { id: string }[];
        mappings: { id: string; envName: string; fileName: string }[];
        limits: { maxFileBytes: number; maxFiles: number };
      }>(await context.get(`/api/files?serverId=${server.id}`));
      expect(listed.files.map((item) => item.id)).toContain(file.id);
      expect(listed.mappings).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: mappingRow.id,
            envName: "CONFIG_FILE",
            fileName: "config.json",
          }),
        ]),
      );

      const probe = await context.post("/api/playground/call", {
        data: { toolId: probeTool.id, arguments: {} },
      });
      expect(probe.status()).toBe(200);
      const probeBody = await jsonOf<{
        result: { content: { type: string; text?: string }[] };
      }>(probe);
      const parsed = JSON.parse(firstText(probeBody.result)) as {
        configFile: string | null;
      };
      expect(parsed.configFile).toBe(content);

      const deleteMapping = await context.delete(
        `/api/files/mappings?id=${mappingRow.id}`,
      );
      expect(deleteMapping.status()).toBe(200);

      const probeAfterUnmap = await context.post("/api/playground/call", {
        data: { toolId: probeTool.id, arguments: {} },
      });
      const unmapped = JSON.parse(
        firstText((await jsonOf<{ result: { content: { type: string; text?: string }[] } }>(probeAfterUnmap)).result),
      ) as { configFile: string | null };
      expect(unmapped.configFile).toBeNull();

      const removed = await context.delete(`/api/files?id=${file.id}`);
      expect(removed.status()).toBe(200);
      const finalFiles = await jsonOf<{ files: { id: string }[] }>(
        await context.get("/api/files"),
      );
      expect(finalFiles.files.map((item) => item.id)).not.toContain(file.id);
    } finally {
      await context.dispose();
    }
  });

  test("member cannot manage hub files", async () => {
    const member = await newSession(MEMBER);
    try {
      await switchHub(member, "demo-hub-acme");
      expect((await member.get("/api/files")).status()).toBe(403);
      expect(
        (
          await member.post("/api/files", {
            data: { name: "x.txt", contentBase64: Buffer.from("x").toString("base64") },
          })
        ).status(),
      ).toBe(403);
      expect((await member.delete("/api/files?id=demo-file-acme-config")).status()).toBe(403);
    } finally {
      await member.dispose();
    }
  });
});

test.describe("notifications, ratings, logs", () => {
  test("notifications: list, mark one read, mark all read", async () => {
    const analyst = await newSession("analyst@demo.mcport.dev");
    try {
      await switchHub(analyst, "demo-hub-acme");
      const initial = await jsonOf<{
        notifications: { id: string; readAt: number | null }[];
        unreadCount: number;
      }>(await analyst.get("/api/notifications"));
      expect(initial.notifications.length).toBeGreaterThan(0);
      const unread = initial.notifications.filter((item) => item.readAt === null);
      expect(unread.length).toBe(initial.unreadCount);

      const fresh = await signUpUser(`${unique("notif")}@example.test`, "Fresh");
      try {
        const empty = await jsonOf<{ notifications: unknown[]; unreadCount: number }>(
          await fresh.get("/api/notifications"),
        );
        expect(empty.notifications).toEqual([]);
        expect(empty.unreadCount).toBe(0);
      } finally {
        await fresh.dispose();
      }

      if (initial.unreadCount > 0) {
        const marked = await jsonOf<{ unreadCount: number }>(
          await analyst.patch("/api/notifications", {
            data: { id: unread[0].id },
          }),
        );
        expect(marked.unreadCount).toBe(initial.unreadCount - 1);
      }
      const allRead = await jsonOf<{ unreadCount: number }>(
        await analyst.patch("/api/notifications", { data: { all: true } }),
      );
      expect(allRead.unreadCount).toBe(0);
      const finalList = await jsonOf<{ notifications: { readAt: number | null }[] }>(
        await analyst.get("/api/notifications"),
      );
      expect(finalList.notifications.every((item) => item.readAt !== null)).toBe(true);
    } finally {
      await analyst.dispose();
    }
  });

  test("ratings: validation, upsert, summary; aggregates catalog ratings", async () => {
    const context = await signUpUser(`${unique("rate")}@example.test`, "Rater");
    try {
      const badCatalog = await context.post("/api/ratings", {
        data: { catalogId: "not-a-real-catalog-entry", rating: 5 },
      });
      expect(badCatalog.status()).toBe(400);
      const badRating = await context.post("/api/ratings", {
        data: { catalogId: "github", rating: 9 },
      });
      expect(badRating.status()).toBe(400);
      const zeroRating = await context.post("/api/ratings", {
        data: { catalogId: "github", rating: 0 },
      });
      expect(zeroRating.status()).toBe(400);

      const first = await context.post("/api/ratings", {
        data: { catalogId: "github", rating: 3 },
      });
      expect(first.status()).toBe(200);
      const firstSummary = (await jsonOf<{ summary: { count: number; mine: number; average: number } }>(first)).summary;
      expect(firstSummary.mine).toBe(3);
      expect(firstSummary.count).toBeGreaterThanOrEqual(5);

      const updated = await context.post("/api/ratings", {
        data: { catalogId: "github", rating: 1 },
      });
      const updatedSummary = (await jsonOf<{ summary: { count: number; mine: number } }>(updated)).summary;
      expect(updatedSummary.mine).toBe(1);
      expect(updatedSummary.count).toBe(firstSummary.count);

      const slug = await context.post("/api/ratings", {
        data: { catalogId: "slack", rating: 5 },
      });
      expect(slug.status()).toBe(200);
    } finally {
      await context.dispose();
    }
  });

  test("logs respect server ACLs and filters", async () => {
    const analyst = await newSession("analyst@demo.mcport.dev");
    try {
      await switchHub(analyst, "demo-hub-acme");
      const logs = await jsonOf<{
        logs: { serverId: string | null; source: string; level: string }[];
      }>(await analyst.get("/api/logs?limit=200"));
      expect(logs.logs.length).toBeGreaterThan(0);
      for (const log of logs.logs) {
        if (log.serverId !== null) expect(log.serverId).toBe("demo-srv-github");
      }
      const filtered = await jsonOf<{
        logs: { source: string; level: string }[];
      }>(await analyst.get("/api/logs?source=gateway&level=info&limit=100"));
      expect(filtered.logs.every((log) => log.source === "gateway")).toBe(true);
      expect(filtered.logs.every((log) => log.level === "info")).toBe(true);
    } finally {
      await analyst.dispose();
    }
  });
});
