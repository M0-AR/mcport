import { expect, test } from "@playwright/test";
import {
  ACME_HUB,
  FIXTURE_STDIO,
  HTTP_MCP_URL,
  MEMBER,
  jsonOf,
  newSession,
  signUpUser,
  switchHub,
  unique,
} from "../helpers";

type ServerView = {
  id: string;
  name: string;
  slug: string;
  transport: string;
  enabled: boolean;
  notes: string | null;
  customInstructions: string | null;
  toolCount: number;
  enabledToolCount: number;
  changedToolCount: number;
  lastError: string | null;
  envKeys: string[];
};
type ToolView = {
  id: string;
  name: string;
  description: string | null;
  enabled: boolean;
  changed: boolean;
  annotations: Record<string, unknown> | null;
};
type Discovery = {
  ok: boolean;
  tools: number;
  added: number;
  changed: number;
  removed: number;
  resources: number;
  resourceTemplates: number;
  prompts: number;
  error?: string;
};

test.describe("servers", () => {
  test("stdio lifecycle: probe, create, drift, toggle, notes, export, import, delete", async () => {
    const context = await signUpUser(
      `${unique("servers")}@example.test`,
      "Server Owner",
    );
    try {
      const badProbe = await context.post("/api/servers/test", {
        data: { transport: "stdio", command: "definitely-not-a-real-command-xyz" },
      });
      expect(badProbe.status()).toBe(200);
      const badResult = await jsonOf<{ ok: boolean; error?: string }>(badProbe);
      expect(badResult.ok).toBe(false);
      expect(badResult.error).toBeTruthy();

      const goodProbe = await context.post("/api/servers/test", {
        data: {
          transport: "stdio",
          command: process.execPath,
          args: [FIXTURE_STDIO],
        },
      });
      expect(goodProbe.status()).toBe(200);
      expect(await jsonOf<{ ok: boolean; tools: number }>(goodProbe)).toMatchObject({
        ok: true,
        tools: 5,
      });

      const invalid = await context.post("/api/servers", {
        data: { transport: "stdio", command: "" },
      });
      expect(invalid.status()).toBe(400);
      const badUrl = await context.post("/api/servers", {
        data: { transport: "http", url: "ftp://example.com/mcp" },
      });
      expect(badUrl.status()).toBe(400);

      const name = unique("Fixture Echo");
      const created = await context.post("/api/servers", {
        data: {
          name,
          description: "Stdio fixture server",
          transport: "stdio",
          command: process.execPath,
          args: [FIXTURE_STDIO],
          env: { MCP_FIXTURE_MODE: "e2e" },
        },
      });
      expect(created.status()).toBe(201);
      const createdBody = await jsonOf<{
        server: ServerView;
        tools: ToolView[];
        discovery: Discovery;
      }>(created);
      expect(createdBody.discovery.ok).toBe(true);
      expect(createdBody.discovery.tools).toBe(5);
      const server = createdBody.server;
      expect(server.transport).toBe("stdio");
      expect(server.envKeys).toEqual(["MCP_FIXTURE_MODE"]);
      expect(createdBody.tools.map((tool) => tool.name).sort()).toEqual([
        "add",
        "delete_everything",
        "echo",
        "fail_tool",
        "sandbox_probe",
      ]);
      const echo = createdBody.tools.find((tool) => tool.name === "echo")!;
      expect(echo.annotations).toMatchObject({ readOnlyHint: true });

      const detail = await jsonOf<{ server: ServerView; tools: ToolView[] }>(
        await context.get(`/api/servers/${server.id}`),
      );
      expect(detail.server.id).toBe(server.id);
      expect(detail.tools).toHaveLength(5);

      const driftUpdate = await context.patch(`/api/servers/${server.id}`, {
        data: {
          env: { MCP_FIXTURE_MODE: "e2e", MCP_FIXTURE_VARIANT: "2" },
          notes: "Fixture notes for drift test",
        },
      });
      expect(driftUpdate.status()).toBe(200);
      const pendingCheck = await jsonOf<{ server: ServerView }>(
        await context.get(`/api/servers/${server.id}`),
      );
      expect(pendingCheck.server.notes).toBe("Fixture notes for drift test");
      expect(pendingCheck.server.envKeys).toEqual([
        "MCP_FIXTURE_MODE",
        "MCP_FIXTURE_VARIANT",
      ]);

      const rediscovered = await context.post(
        `/api/servers/${server.id}/discover`,
      );
      expect(rediscovered.status()).toBe(200);
      const drift = await jsonOf<{ discovery: Discovery; tools: ToolView[] }>(
        rediscovered,
      );
      expect(drift.discovery.ok).toBe(true);
      expect(drift.discovery.added).toBe(1);
      expect(drift.discovery.removed).toBe(1);
      expect(drift.tools.map((tool) => tool.name).sort()).toEqual([
        "add",
        "echo",
        "fail_tool",
        "sandbox_probe",
        "summarize",
      ]);
      expect(drift.tools.find((tool) => tool.name === "echo")?.changed).toBe(true);
      expect(drift.tools.find((tool) => tool.name === "summarize")?.changed).toBe(false);

      const toggle = await context.patch(`/api/tools/${echo.id}`, {
        data: { enabled: false },
      });
      expect(toggle.status()).toBe(200);
      const afterToggle = await jsonOf<{ tools: ToolView[] }>(
        await context.get(`/api/servers/${server.id}`),
      );
      expect(
        afterToggle.tools.find((tool) => tool.name === "echo")?.enabled,
      ).toBe(false);

      const exportResponse = await context.get("/api/servers/export");
      expect(exportResponse.status()).toBe(200);
      const exported = await jsonOf<{
        version: number;
        servers: { name: string; transport: string }[];
      }>(exportResponse);
      expect(exported.version).toBe(1);
      expect(exported.servers.map((item) => item.name)).toContain(name);
      expect(
        exported.servers.every((item) => !("env" in item)),
      ).toBe(true);

      const importName = unique("Imported Echo");
      const imported = await context.post("/api/servers/import", {
        data: {
          mcpServers: {
            [importName]: {
              command: process.execPath,
              args: [FIXTURE_STDIO],
            },
          },
        },
      });
      expect(imported.status()).toBe(201);
      expect(await jsonOf<{ added: number; failed: unknown[] }>(imported)).toMatchObject({
        added: 1,
        failed: [],
      });
      const duplicateImport = await context.post("/api/servers/import", {
        data: {
          mcpServers: {
            [importName]: { command: process.execPath, args: [FIXTURE_STDIO] },
          },
        },
      });
      expect(
        await jsonOf<{ added: number; failed: { name: string }[] }>(duplicateImport),
      ).toMatchObject({ added: 0 });
      const badImport = await context.post("/api/servers/import", {
        data: { nope: true },
      });
      expect(badImport.status()).toBe(400);

      const access = await jsonOf<{ members: unknown[] }>(
        await context.get(`/api/servers/${server.id}/access`),
      );
      expect(Array.isArray(access.members)).toBe(true);

      const deleted = await context.delete(`/api/servers/${server.id}`);
      expect(deleted.status()).toBe(200);
      const gone = await context.get(`/api/servers/${server.id}`);
      expect(gone.status()).toBe(404);
    } finally {
      await context.dispose();
    }
  });

  test("HTTP server: probe, create, discover, delete", async () => {
    const context = await signUpUser(
      `${unique("http-srv")}@example.test`,
      "HTTP Owner",
    );
    try {
      const probe = await context.post("/api/servers/test", {
        data: { transport: "http", url: HTTP_MCP_URL },
      });
      expect(probe.status()).toBe(200);
      expect(await jsonOf<{ ok: boolean; tools: number }>(probe)).toMatchObject({
        ok: true,
        tools: 3,
      });

      const created = await context.post("/api/servers", {
        data: {
          name: unique("HTTP Fixture"),
          transport: "http",
          url: HTTP_MCP_URL,
          headers: { "X-Test": "1" },
        },
      });
      expect(created.status()).toBe(201);
      const body = await jsonOf<{
        server: ServerView;
        tools: ToolView[];
        discovery: Discovery;
      }>(created);
      expect(body.discovery.ok).toBe(true);
      expect(body.server.transport).toBe("http");
      expect(body.tools.map((tool) => tool.name).sort()).toEqual([
        "create_ticket",
        "get_page",
        "search_docs",
      ]);

      const removed = await context.delete(`/api/servers/${body.server.id}`);
      expect(removed.status()).toBe(200);
    } finally {
      await context.dispose();
    }
  });

  test("member ACL: Priya sees only granted servers in Acme hub", async () => {
    const member = await newSession(MEMBER);
    try {
      await switchHub(member, ACME_HUB);
      const listed = await jsonOf<{ servers: ServerView[] }>(
        await member.get("/api/servers"),
      );
      const ids = listed.servers.map((server) => server.id).sort();
      expect(ids).toEqual(["demo-srv-filesystem", "demo-srv-slack"]);

      const denied = await member.get("/api/servers/demo-srv-github");
      expect([403, 404]).toContain(denied.status());

      const deniedPlayground = await member.post("/api/playground/call", {
        data: {
          toolId: "demo-tool-github-search",
          arguments: { query: "mcport" },
        },
      });
      expect([403, 404]).toContain(deniedPlayground.status());

      const deniedCreate = await member.post("/api/servers", {
        data: {
          name: unique("Denied"),
          transport: "stdio",
          command: process.execPath,
          args: [FIXTURE_STDIO],
        },
      });
      expect(deniedCreate.status()).toBe(403);

      const deniedDiscover = await member.post(
        "/api/servers/demo-srv-slack/discover",
      );
      expect(deniedDiscover.status()).toBe(403);

      const deniedAccess = await member.get("/api/servers/demo-srv-slack/access");
      expect(deniedAccess.status()).toBe(403);

      const allowedDetail = await member.get("/api/servers/demo-srv-slack");
      expect(allowedDetail.status()).toBe(200);
    } finally {
      await member.dispose();
    }
  });

  test("manager can grant and revoke member server access", async () => {
    const owner = await newSession();
    const analyst = await newSession("analyst@demo.mcport.dev");
    try {
      await switchHub(owner, ACME_HUB);
      await switchHub(analyst, ACME_HUB);

      const before = await jsonOf<{ servers: ServerView[] }>(
        await analyst.get("/api/servers"),
      );
      expect(before.servers.map((server) => server.id)).toEqual([
        "demo-srv-github",
      ]);

      const grant = await owner.put("/api/servers/demo-srv-slack/access", {
        data: { userId: "demo-user-analyst", allowed: true },
      });
      expect(grant.status()).toBe(200);

      const during = await jsonOf<{ servers: ServerView[] }>(
        await analyst.get("/api/servers"),
      );
      expect(during.servers.map((server) => server.id).sort()).toEqual([
        "demo-srv-github",
        "demo-srv-slack",
      ]);

      const revoke = await owner.put("/api/servers/demo-srv-slack/access", {
        data: { userId: "demo-user-analyst", allowed: false },
      });
      expect(revoke.status()).toBe(200);
      const after = await jsonOf<{ servers: ServerView[] }>(
        await analyst.get("/api/servers"),
      );
      expect(after.servers.map((server) => server.id)).toEqual([
        "demo-srv-github",
      ]);
    } finally {
      await owner.dispose();
      await analyst.dispose();
    }
  });
});
