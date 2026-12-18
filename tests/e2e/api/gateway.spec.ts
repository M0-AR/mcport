import { expect, test, request as playwrightRequest } from "@playwright/test";
import {
  BASE_URL,
  FIXTURE_STDIO,
  McpTestClient,
  firstText,
  gatewayRequest,
  jsonOf,
  newSession,
  signUpUser,
  switchHub,
  unique,
} from "../helpers";
import { demoKey } from "../helpers";

test.describe("MCP gateway transport hardening", () => {
  test("rejects missing auth, bad keys, bad origin, bad host, bad content-type", async () => {
    const context = await playwrightRequest.newContext({ baseURL: BASE_URL });
    try {
      const noAuth = await gatewayRequest(context, {
        body: { jsonrpc: "2.0", id: 1, method: "ping" },
      });
      expect(noAuth.status).toBe(401);
      expect(noAuth.headers["www-authenticate"]).toContain("Bearer");

      const badKey = await gatewayRequest(context, {
        apiKey: "mcport_not-a-real-key",
        body: { jsonrpc: "2.0", id: 1, method: "ping" },
      });
      expect(badKey.status).toBe(401);

      const key = demoKey("demo-key-acme-owner");
      const badOrigin = await gatewayRequest(context, {
        apiKey: key,
        headers: { origin: "http://evil.example" },
        body: { jsonrpc: "2.0", id: 1, method: "ping" },
      });
      expect(badOrigin.status).toBe(403);

      const sameOrigin = await gatewayRequest(context, {
        apiKey: key,
        headers: { origin: BASE_URL },
        body: { jsonrpc: "2.0", id: 1, method: "ping" },
      });
      expect(sameOrigin.status).not.toBe(403);

      const badHost = await gatewayRequest(context, {
        apiKey: key,
        headers: { host: "evil.example" },
        body: { jsonrpc: "2.0", id: 1, method: "ping" },
      });
      expect(badHost.status).toBe(421);

      const badContentType = await gatewayRequest(context, {
        apiKey: key,
        headers: { "content-type": "text/plain" },
        rawBody: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
      });
      expect(badContentType.status).toBe(400);
    } finally {
      await context.dispose();
    }
  });

  test("seed owner gateway lists enabled tools across Acme servers", async () => {
    const context = await newSession("owner@demo.mcport.dev");
    try {
      await switchHub(context, "demo-hub-acme");
      const client = new McpTestClient(context, demoKey("demo-key-acme-owner"));
      const init = await client.initialize();
      expect(init).toHaveProperty("serverInfo");
      const tools = await client.listTools();
      const names = tools.map((tool) => tool.name).sort();
      expect(names).toEqual(
        expect.arrayContaining([
          "filesystem__read_file",
          "github__search_repositories",
          "linear__list_issues",
          "postgres__query",
          "slack__slack_search",
        ]),
      );
      expect(names).not.toContain("staging__deploy_preview");
      expect(names.length).toBe(14);
      const github = tools.find((tool) => tool.name === "github__search_repositories")!;
      expect(github.description).toBeTruthy();
      expect(github.inputSchema).toBeTruthy();
    } finally {
      await context.dispose();
    }
  });
});

test.describe("MCP gateway end-to-end with a live stdio server", () => {
  test("initialize, list, call, error result, disabled tool, logs, revoke", async () => {
    const context = await signUpUser(
      `${unique("gateway")}@example.test`,
      "Gateway Owner",
    );
    try {
      const serverName = unique("Echo Fixture");
      const createdServer = await context.post("/api/servers", {
        data: {
          name: serverName,
          transport: "stdio",
          command: process.execPath,
          args: [FIXTURE_STDIO],
          env: { MCPORT_FIXTURE_MODE: "gateway-e2e" },
        },
      });
      expect(createdServer.status()).toBe(201);
      const { server, tools } = await jsonOf<{
        server: { id: string; slug: string };
        tools: { id: string; name: string }[];
      }>(createdServer);
      const echoTool = tools.find((tool) => tool.name === "echo")!;

      const createdKey = await context.post("/api/keys", {
        data: { label: "Gateway test key" },
      });
      expect(createdKey.status()).toBe(201);
      const { key, secret } = await jsonOf<{
        key: { id: string; label: string };
        secret: string;
      }>(createdKey);

      const client = new McpTestClient(context, secret);
      const init = (await client.initialize()) as {
        serverInfo?: { name?: string };
      };
      expect(init.serverInfo?.name).toBe("mcport");

      const listed = await client.listTools();
      const exposedNames = listed.map((tool) => tool.name);
      expect(exposedNames).toEqual(
        expect.arrayContaining([
          `${server.slug}__echo`,
          `${server.slug}__add`,
          `${server.slug}__fail_tool`,
          `${server.slug}__sandbox_probe`,
        ]),
      );

      const echoResult = await client.callTool(`${server.slug}__echo`, {
        text: "hello gateway",
      });
      expect(echoResult.isError).toBeFalsy();
      expect(firstText(echoResult)).toBe("hello gateway");

      const addResult = await client.callTool(`${server.slug}__add`, {
        a: 2,
        b: 40,
      });
      expect(firstText(addResult)).toBe("42");

      const probeResult = await client.callTool(`${server.slug}__sandbox_probe`, {});
      expect(JSON.parse(firstText(probeResult))).toMatchObject({
        variant: "1",
        marker: "gateway-e2e",
      });

      const failing = await client.callTool(`${server.slug}__fail_tool`, {});
      expect(failing.isError).toBe(true);
      expect(firstText(failing)).toContain("simulated tool failure");

      const logs = await jsonOf<{
        logs: {
          source: string;
          event: string;
          toolName: string | null;
          level: string;
          meta: Record<string, unknown> | null;
        }[];
      }>(await context.get("/api/logs?source=gateway&limit=50"));
      const echoLog = logs.logs.find(
        (log) => log.event === "tool_call" && log.toolName === "echo",
      );
      expect(echoLog).toBeTruthy();
      expect(echoLog!.meta).toMatchObject({
        apiKeyId: key.id,
        apiKeyLabel: "Gateway test key",
        argKeys: ["text"],
        isError: false,
      });
      const failedLog = logs.logs.find(
        (log) => log.event === "tool_call" && log.toolName === "fail_tool",
      );
      expect(failedLog?.level).toBe("warn");
      expect(failedLog?.meta).toMatchObject({ isError: true });

      const authFailedLogs = await jsonOf<{
        logs: { source: string; event: string }[];
      }>(await context.get("/api/logs?limit=100"));
      expect(
        authFailedLogs.logs.some((log) => log.event === "server_added"),
      ).toBe(true);

      const disable = await context.patch(`/api/tools/${echoTool.id}`, {
        data: { enabled: false },
      });
      expect(disable.status()).toBe(200);
      const afterDisable = await new McpTestClient(context, secret);
      await afterDisable.initialize();
      const namesAfter = (await afterDisable.listTools()).map((tool) => tool.name);
      expect(namesAfter).not.toContain(`${server.slug}__echo`);
      expect(namesAfter).toContain(`${server.slug}__add`);

      const revoked = await context.delete(`/api/keys/${key.id}`);
      expect(revoked.status()).toBe(200);
      const afterRevoke = await gatewayRequest(context, {
        apiKey: secret,
        body: { jsonrpc: "2.0", id: 1, method: "ping" },
      });
      expect(afterRevoke.status).toBe(401);
    } finally {
      await context.dispose();
    }
  });

  test("member key routes through ACL-scoped servers", async () => {
    const member = await newSession("member@demo.mcport.dev");
    try {
      await switchHub(member, "demo-hub-sandbox");
      const createdServer = await member.get("/api/servers");
      expect(createdServer.status()).toBe(200);
      const listed = await jsonOf<{ servers: { id: string }[] }>(createdServer);
      expect(listed.servers.map((server) => server.id)).toEqual([
        "demo-srv-playwright",
      ]);

      const memberKey = demoKey("demo-key-acme-member");
      const acmeContext = await newSession("member@demo.mcport.dev");
      await switchHub(acmeContext, "demo-hub-acme");
      const client = new McpTestClient(acmeContext, memberKey);
      await client.initialize();
      const tools = (await client.listTools()).map((tool) => tool.name).sort();
      expect(tools).toEqual(
        expect.arrayContaining(["filesystem__read_file", "slack__slack_search"]),
      );
      expect(tools).not.toContain("github__search_repositories");
      expect(tools).not.toContain("linear__list_issues");
      await acmeContext.dispose();
    } finally {
      await member.dispose();
    }
  });

  test("per-key rate limit returns 429 with Retry-After", async () => {
    const context = await signUpUser(
      `${unique("ratelimit")}@example.test`,
      "Rate Limit",
    );
    try {
      const createdKey = await context.post("/api/keys", {
        data: { label: "Rate limited key" },
      });
      const { secret } = await jsonOf<{ secret: string }>(createdKey);
      const payload = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" });
      const send = () =>
        context.fetch("/api/mcp", {
          method: "POST",
          headers: {
            authorization: `Bearer ${secret}`,
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
          },
          data: payload,
        });
      for (let batch = 0; batch < 15; batch += 1) {
        const responses = await Promise.all(
          Array.from({ length: 20 }, () => send()),
        );
        for (const response of responses) {
          expect(response.status()).not.toBe(429);
        }
      }
      const limited = await send();
      expect(limited.status()).toBe(429);
      expect(limited.headers()["retry-after"]).toBe("60");
      expect(await jsonOf<{ error: string }>(limited)).toMatchObject({
        error: expect.stringContaining("Rate limit"),
      });

      const logs = await jsonOf<{ logs: { event: string }[] }>(
        await context.get("/api/logs?source=gateway&limit=20"),
      );
      expect(logs.logs.some((log) => log.event === "rate_limited")).toBe(true);
    } finally {
      await context.dispose();
    }
  });
});
