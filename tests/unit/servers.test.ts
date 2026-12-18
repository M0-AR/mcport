import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { decryptJson, encryptJson } from "@/lib/crypto";
import { getConfig } from "@/lib/config";
import { getDb, type Hub } from "@/lib/db";
import { InputError, NotFoundError } from "@/lib/errors";
import { createHubFile, createMapping, materializeServerFiles } from "@/lib/files";
import { createHub } from "@/lib/hubs";
import {
  countCatalogInstalls,
  createServer,
  deleteServer,
  getServerRow,
  getServerWithCounts,
  getToolForHub,
  installedCatalogIds,
  listPrimitivesForServer,
  listServersWithCounts,
  listToolsForServer,
  serializePrimitive,
  serializeServer,
  serializeTool,
  slugify,
  updateServer,
} from "@/lib/servers";
import { createUser } from "./helpers";

let owner: { id: string };
let hub: Hub;
let otherHub: Hub;

beforeEach(() => {
  owner = createUser();
  hub = createHub(owner.id, "Servers Hub");
  otherHub = createHub(owner.id, "Other Servers Hub");
});

function insertTool(serverId: string, name: string, overrides: Record<string, unknown> = {}) {
  const now = Date.now();
  const row = {
    id: `tool-${serverId}-${name}`,
    serverId,
    name,
    description: "Tool description",
    inputSchemaJson: JSON.stringify({
      type: "object",
      properties: { text: { type: "string" } },
    }),
    annotationsJson: JSON.stringify({ readOnlyHint: true }),
    hash: "abc",
    enabled: 1,
    changed: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
  getDb()
    .prepare(
      `INSERT INTO server_tools (id, serverId, name, description, inputSchemaJson, annotationsJson, hash, enabled, changed, createdAt, updatedAt)
       VALUES (@id, @serverId, @name, @description, @inputSchemaJson, @annotationsJson, @hash, @enabled, @changed, @createdAt, @updatedAt)`,
    )
    .run(row);
  return row;
}

describe("slugify", () => {
  it("builds url-safe slugs with a fallback", () => {
    expect(slugify("My GitHub Server!")).toBe("my-github-server");
    expect(slugify("  --Hello---World--  ")).toBe("hello-world");
    expect(slugify("snake_case name")).toBe("snake-case-name");
    expect(slugify("")).toBe("server");
    expect(slugify("!!!")).toBe("server");
    expect(slugify("123")).toBe("123");
    expect(slugify("Ünïcode")).toBe("n-code");
    expect(slugify("a".repeat(80))).toHaveLength(40);
  });
});

describe("createServer for stdio", () => {
  it("creates a stdio server with encrypted env and parsed args", async () => {
    const server = await createServer(hub.id, {
      name: "Local Tools",
      transport: "stdio",
      command: " node ",
      args: ["server.js", "--flag"],
      env: { API_TOKEN: "super-secret", PORT: 3000, DEBUG: true },
      description: "  Local tools  ",
      notes: "some notes",
      customInstructions: "be helpful",
    });
    expect(server.transport).toBe("stdio");
    expect(server.slug).toBe("local-tools");
    expect(server.command).toBe("node");
    expect(server.url).toBeNull();
    expect(server.enabled).toBe(1);
    expect(server.lastError).toBeNull();
    expect(server.toolCount).toBe(0);
    const raw = getServerRow(hub.id, server.id);
    expect(raw.envEnc).not.toContain("super-secret");
    expect(decryptJson(raw.envEnc, {})).toEqual({
      API_TOKEN: "super-secret",
      PORT: "3000",
      DEBUG: "true",
    });
    const serialized = serializeServer(server);
    expect(serialized.args).toEqual(["server.js", "--flag"]);
    expect(serialized.envKeys).toEqual(["API_TOKEN", "DEBUG", "PORT"]);
    expect(serialized.headerKeys).toEqual([]);
    expect(serialized.description).toBe("Local tools");
    expect(serialized.notes).toBe("some notes");
    expect(JSON.stringify(serialized)).not.toContain("super-secret");
  });

  it("defaults transport to stdio, handles string args, empty env and defaults", async () => {
    const server = await createServer(hub.id, {
      name: "Defaults",
      command: "node",
      args: "one  two\tthree",
      env: {},
    });
    expect(server.transport).toBe("stdio");
    expect(JSON.parse(server.argsJson)).toEqual(["one", "two", "three"]);
    expect(server.envEnc).toBeNull();
    const serialized = serializeServer(server);
    expect(serialized.args).toEqual(["one", "two", "three"]);
    expect(serialized.description).toBeNull();
    expect(serialized.envKeys).toEqual([]);
  });

  it("validates stdio inputs", async () => {
    await expect(createServer(hub.id, { name: "No command" })).rejects.toThrow(
      InputError,
    );
    await expect(
      createServer(hub.id, { name: "", command: "node" }),
    ).rejects.toThrow(/Name is required/);
    await expect(
      createServer(hub.id, { name: "x".repeat(81), command: "node" }),
    ).rejects.toThrow(/80/);
    await expect(
      createServer(hub.id, { name: "Bad transport", transport: "sse", command: "node" }),
    ).rejects.toThrow(InputError);
    await expect(
      createServer(hub.id, { name: "Bad args", command: "node", args: [1, 2] }),
    ).rejects.toThrow(InputError);
    await expect(
      createServer(hub.id, { name: "Bad args 2", command: "node", args: { a: 1 } }),
    ).rejects.toThrow(InputError);
    await expect(
      createServer(hub.id, {
        name: "Bad env",
        command: "node",
        env: { "BAD-KEY": "x" },
      }),
    ).rejects.toThrow(/Invalid Environment variables key/);
    await expect(
      createServer(hub.id, {
        name: "Bad env value",
        command: "node",
        env: { GOOD: { nested: true } },
      }),
    ).rejects.toThrow(InputError);
    await expect(
      createServer(hub.id, {
        name: "Headers not allowed",
        command: "node",
        headers: { Authorization: "x" },
      }),
    ).rejects.toThrow(/Headers only apply to HTTP/);
    await expect(
      createServer(hub.id, {
        name: "OAuth not allowed",
        command: "node",
        oauthClientId: "cid",
      }),
    ).rejects.toThrow(/OAuth settings only apply to HTTP/);
    await expect(
      createServer(hub.id, {
        name: "Long description",
        command: "node",
        description: "x".repeat(501),
      }),
    ).rejects.toThrow(/Description must be 500/);
    await expect(
      createServer(hub.id, {
        name: "Bad notes",
        command: "node",
        notes: 42,
      }),
    ).rejects.toThrow(/Notes must be text/);
    await expect(
      createServer(hub.id, {
        name: "Bad catalog",
        command: "node",
        catalogId: "c".repeat(81),
      }),
    ).rejects.toThrow(/Catalog id/);
    await expect(
      createServer(hub.id, {
        name: "Bad description type",
        command: "node",
        description: 12,
      }),
    ).rejects.toThrow(/Description must be text/);
  });

  it("deduplicates slugs within a hub but not across hubs", async () => {
    const first = await createServer(hub.id, { name: "Same Name", command: "node" });
    const second = await createServer(hub.id, { name: "Same Name", command: "node" });
    const third = await createServer(hub.id, { name: "same name!", command: "node" });
    expect(first.slug).toBe("same-name");
    expect(second.slug).toBe("same-name-2");
    expect(third.slug).toBe("same-name-3");
    const other = await createServer(otherHub.id, {
      name: "Same Name",
      command: "node",
    });
    expect(other.slug).toBe("same-name");
  });
});

describe("createServer for HTTP", () => {
  it("stores http settings, encrypts headers and oauth secret", async () => {
    const server = await createServer(hub.id, {
      name: "Remote MCP",
      transport: "http",
      url: "https://mcp.example.com/mcp",
      headers: { Authorization: "Bearer abc", "X-Custom": "1" },
      oauthClientId: "client-123",
      oauthClientSecret: "oauth-secret",
      oauthScopes: "read write",
      catalogId: "github",
    });
    expect(server.transport).toBe("http");
    expect(server.url).toBe("https://mcp.example.com/mcp");
    expect(server.command).toBeNull();
    const raw = getServerRow(hub.id, server.id);
    expect(raw.headersEnc).not.toContain("Bearer abc");
    expect(raw.oauthClientSecretEnc).not.toContain("oauth-secret");
    expect(decryptJson(raw.headersEnc, {})).toEqual({
      Authorization: "Bearer abc",
      "X-Custom": "1",
    });
    const serialized = serializeServer(server);
    expect(serialized.headerKeys).toEqual(["Authorization", "X-Custom"]);
    expect(serialized.envKeys).toEqual([]);
    expect(serialized.oauthClientId).toBe("client-123");
    expect(serialized.oauthScopes).toBe("read write");
    expect(serialized.hasOAuthSecret).toBe(true);
    expect(serialized.oauthConnected).toBe(false);
    expect(JSON.stringify(serialized)).not.toContain("oauth-secret");
    expect(JSON.stringify(serialized)).not.toContain("Bearer abc");
  });

  it("validates http inputs", async () => {
    await expect(
      createServer(hub.id, { name: "No url", transport: "http" }),
    ).rejects.toThrow(/URL is required/);
    await expect(
      createServer(hub.id, { name: "Bad url", transport: "http", url: "not a url" }),
    ).rejects.toThrow(/valid http/);
    await expect(
      createServer(hub.id, {
        name: "Ftp url",
        transport: "http",
        url: "ftp://example.com/mcp",
      }),
    ).rejects.toThrow(/valid http/);
    await expect(
      createServer(hub.id, {
        name: "Env on http",
        transport: "http",
        url: "https://example.com/mcp",
        env: { A: "1" },
      }),
    ).rejects.toThrow(/Environment variables only apply to stdio/);
    await expect(
      createServer(hub.id, {
        name: "Headers not object",
        transport: "http",
        url: "https://example.com/mcp",
        headers: "nope",
      }),
    ).rejects.toThrow(/Headers must be an object/);
  });
});

describe("serialization helpers", () => {
  it("survives corrupted stored JSON", async () => {
    const server = await createServer(hub.id, { name: "Corrupt", command: "node" });
    getDb()
      .prepare(
        "UPDATE servers SET argsJson = ?, envEnc = ? WHERE id = ?",
      )
      .run("{not-json", "v1:broken", server.id);
    const row = getServerWithCounts(hub.id, server.id)!;
    const serialized = serializeServer(row);
    expect(serialized.args).toEqual([]);
    expect(serialized.envKeys).toEqual([]);

    const toolRow = insertTool(server.id, "broken", {
      inputSchemaJson: "{bad",
      annotationsJson: "also bad",
    });
    const tool = serializeTool(toolRow as never);
    expect(tool.inputSchema).toEqual({ type: "object", additionalProperties: true });
    expect(tool.annotations).toBeNull();

    const now = Date.now();
    const primitive = serializePrimitive({
      id: "p1",
      serverId: server.id,
      kind: "prompt",
      name: "p",
      description: null,
      payloadJson: "{oops",
      createdAt: now,
      updatedAt: now,
    });
    expect(primitive.payload).toBeNull();
    expect(primitive.kind).toBe("prompt");
  });

  it("sorts tools and primitives by name", async () => {
    const server = await createServer(hub.id, { name: "Sorted", command: "node" });
    insertTool(server.id, "zeta");
    insertTool(server.id, "Alpha");
    insertTool(server.id, "beta");
    expect(listToolsForServer(server.id).map((tool) => tool.name)).toEqual([
      "Alpha",
      "beta",
      "zeta",
    ]);
    const now = Date.now();
    const insertPrimitive = (id: string, kind: string, name: string) =>
      getDb()
        .prepare(
          "INSERT INTO server_primitives (id, serverId, kind, name, description, payloadJson, createdAt, updatedAt) VALUES (?, ?, ?, ?, NULL, ?, ?, ?)",
        )
        .run(id, server.id, kind, name, "{}", now, now);
    insertPrimitive("p2", "prompt", "beta");
    insertPrimitive("p1", "prompt", "Alpha");
    insertPrimitive("p3", "resource", "zeta");
    expect(listPrimitivesForServer(server.id).map((item) => item.name)).toEqual([
      "Alpha",
      "beta",
      "zeta",
    ]);
  });
});

describe("listing and lookup", () => {
  it("orders servers by creation and scopes lookups to the hub", async () => {
    const first = await createServer(hub.id, { name: "First", command: "node" });
    const second = await createServer(hub.id, { name: "Second", command: "node" });
    expect(listServersWithCounts(hub.id).map((item) => item.id)).toEqual([
      first.id,
      second.id,
    ]);
    expect(getServerWithCounts(otherHub.id, first.id)).toBeUndefined();
    expect(() => getServerRow(otherHub.id, first.id)).toThrow(NotFoundError);
    const tool = insertTool(first.id, "echo");
    expect(getToolForHub(hub.id, tool.id).server.id).toBe(first.id);
    expect(() => getToolForHub(otherHub.id, tool.id)).toThrow(NotFoundError);
    expect(() => getToolForHub(hub.id, "missing-tool")).toThrow(NotFoundError);
  });

  it("computes tool counts", async () => {
    const server = await createServer(hub.id, { name: "Counts", command: "node" });
    insertTool(server.id, "a");
    insertTool(server.id, "b", { enabled: 0 });
    insertTool(server.id, "c", { changed: 1 });
    const row = getServerWithCounts(hub.id, server.id)!;
    expect(row.toolCount).toBe(3);
    expect(row.enabledToolCount).toBe(2);
    expect(row.changedToolCount).toBe(1);
  });

  it("maps catalog installs by catalogId or url", async () => {
    const catalog = [
      { id: "github", url: "https://mcp.github.com/mcp" },
      { id: "slack", url: "https://mcp.slack.com/mcp" },
      { id: "linear" },
    ];
    const baseline = countCatalogInstalls(catalog);
    const byCatalog = await createServer(hub.id, {
      name: "GH",
      transport: "http",
      url: "https://custom.example.com/mcp",
      catalogId: "github",
    });
    const byUrl = await createServer(otherHub.id, {
      name: "Slack URL",
      transport: "http",
      url: "https://mcp.slack.com/mcp",
    });
    await createServer(hub.id, { name: "Unrelated", command: "node" });
    expect(countCatalogInstalls(catalog)).toEqual({
      github: baseline.github + 1,
      slack: baseline.slack + 1,
      linear: baseline.linear,
    });
    expect(
      installedCatalogIds([byCatalog, byUrl], catalog),
    ).toEqual({
      github: byCatalog.id,
      slack: byUrl.id,
    });
  });
});

describe("updateServer", () => {
  it("renames, toggles and records config changes", async () => {
    const server = await createServer(hub.id, {
      name: "Original",
      command: "node",
      env: { A: "1" },
      description: "First",
    });
    const same = await updateServer(hub.id, server.id, { notes: "hello" });
    expect(same.slug).toBe("original");
    expect(same.notes).toBe("hello");
    expect(same.description).toBe("First");
    expect(same.enabled).toBe(1);

    const updated = await updateServer(hub.id, server.id, {
      name: "Renamed",
      enabled: false,
      description: "Second",
      customInstructions: "Always cite sources",
      env: { B: "2" },
      command: "node --inspect",
      args: ["a.js"],
    });
    expect(updated.name).toBe("Renamed");
    expect(updated.slug).toBe("renamed");
    expect(updated.enabled).toBe(0);
    expect(updated.description).toBe("Second");
    expect(updated.customInstructions).toBe("Always cite sources");
    expect(decryptJson(updated.envEnc, {})).toEqual({ B: "2" });
    expect(updated.command).toBe("node --inspect");
    expect(JSON.parse(updated.argsJson)).toEqual(["a.js"]);
    const logs = getDb()
      .prepare(
        "SELECT metaJson FROM logs WHERE serverId = ? AND event = 'server_updated' ORDER BY id DESC",
      )
      .all(server.id) as Array<{ metaJson: string }>;
    expect(JSON.parse(logs[0].metaJson)).toEqual({
      configChanged: true,
      enabled: false,
    });
    expect(JSON.parse(logs[1].metaJson)).toEqual({
      configChanged: false,
      enabled: true,
    });
  });

  it("validates transport-specific fields on stdio servers", async () => {
    const server = await createServer(hub.id, { name: "Stdio", command: "node" });
    await expect(
      updateServer(hub.id, server.id, { url: "https://example.com/mcp" }),
    ).rejects.toThrow(/URL is not used by stdio/);
    await expect(
      updateServer(hub.id, server.id, { headers: { A: "1" } }),
    ).rejects.toThrow(/Headers only apply to HTTP/);
    await expect(
      updateServer(hub.id, server.id, { command: "" }),
    ).rejects.toThrow(/Command is required/);
    await expect(
      updateServer(hub.id, server.id, { env: { "BAD KEY": "1" } }),
    ).rejects.toThrow(InputError);
    await expect(
      updateServer(hub.id, server.id, { name: "" }),
    ).rejects.toThrow(InputError);
    await expect(
      updateServer(otherHub.id, server.id, { name: "Nope" }),
    ).rejects.toThrow(NotFoundError);
  });

  it("clears stdio secrets and keeps them when empty env is omitted", async () => {
    const server = await createServer(hub.id, {
      name: "Secrets",
      command: "node",
      env: { TOKEN: "abc" },
    });
    const untouched = await updateServer(hub.id, server.id, {
      env: {},
      notes: "keep env",
    });
    expect(decryptJson(untouched.envEnc, {})).toEqual({ TOKEN: "abc" });
    const cleared = await updateServer(hub.id, server.id, { clearSecrets: true });
    expect(cleared.envEnc).toBeNull();
    expect(serializeServer(cleared).envKeys).toEqual([]);
  });

  it("clears oauth state on url change, oauth updates and clearOAuth", async () => {
    const server = await createServer(hub.id, {
      name: "OAuth Server",
      transport: "http",
      url: "https://oauth.example.com/mcp",
      oauthClientId: "cid",
      oauthClientSecret: "csecret",
      oauthScopes: "read",
    });
    getDb()
      .prepare(
        "UPDATE servers SET oauthClientInfoEnc = ?, oauthTokenEnc = ? WHERE id = ?",
      )
      .run(encryptJson({ client: "info" }), encryptJson({ token: "t" }), server.id);
    expect(serializeServer(getServerWithCounts(hub.id, server.id)!).oauthConnected).toBe(
      true,
    );

    const renamed = await updateServer(hub.id, server.id, { notes: "same url" });
    expect(renamed.oauthTokenEnc).not.toBeNull();

    const changedUrl = await updateServer(hub.id, server.id, {
      url: "https://oauth2.example.com/mcp",
    });
    expect(changedUrl.oauthTokenEnc).toBeNull();
    expect(changedUrl.oauthClientInfoEnc).toBeNull();
    expect(changedUrl.oauthClientId).toBe("cid");

    getDb()
      .prepare(
        "UPDATE servers SET oauthClientInfoEnc = ?, oauthTokenEnc = ? WHERE id = ?",
      )
      .run(encryptJson({ client: "info" }), encryptJson({ token: "t" }), server.id);
    const newClient = await updateServer(hub.id, server.id, {
      oauthClientId: "cid-2",
    });
    expect(newClient.oauthClientId).toBe("cid-2");
    expect(newClient.oauthTokenEnc).toBeNull();
    expect(newClient.oauthClientInfoEnc).toBeNull();

    const updatedSecret = await updateServer(hub.id, server.id, {
      oauthClientSecret: "new-secret",
      oauthScopes: "read write",
    });
    expect(updatedSecret.oauthScopes).toBe("read write");
    expect(decryptJson(updatedSecret.oauthClientSecretEnc, null)).toBe(
      "new-secret",
    );

    const cleared = await updateServer(hub.id, server.id, { clearOAuth: true });
    expect(cleared.oauthClientId).toBeNull();
    expect(cleared.oauthClientSecretEnc).toBeNull();
    expect(cleared.oauthScopes).toBeNull();
    expect(cleared.oauthTokenEnc).toBeNull();
    expect(serializeServer(cleared).hasOAuthSecret).toBe(false);
  });

  it("updates headers on http servers and validates conflicting fields", async () => {
    const server = await createServer(hub.id, {
      name: "HTTP Update",
      transport: "http",
      url: "https://http.example.com/mcp",
      headers: { A: "1" },
    });
    await expect(
      updateServer(hub.id, server.id, { command: "node" }),
    ).rejects.toThrow(/Command is not used by HTTP/);
    await expect(
      updateServer(hub.id, server.id, { env: { A: "1" } }),
    ).rejects.toThrow(/Environment variables only apply to stdio/);
    await expect(
      updateServer(hub.id, server.id, { url: "nope" }),
    ).rejects.toThrow(/valid http/);
    const updated = await updateServer(hub.id, server.id, {
      headers: { B: "2", C: "3" },
    });
    expect(serializeServer(updated).headerKeys).toEqual(["B", "C"]);
    const clearedHeaders = await updateServer(hub.id, server.id, {
      headers: {},
      clearSecrets: true,
    });
    expect(serializeServer(clearedHeaders).headerKeys).toEqual([]);
  });

  it("changes slug on rename without clobbering existing slugs", async () => {
    const first = await createServer(hub.id, { name: "Alpha", command: "node" });
    const second = await createServer(hub.id, { name: "Beta", command: "node" });
    const renamed = await updateServer(hub.id, second.id, { name: "Alpha" });
    expect(renamed.slug).toBe("alpha-2");
    const firstAgain = await updateServer(hub.id, first.id, { name: "Beta" });
    expect(firstAgain.slug).toBe("beta");
  });
});

describe("deleteServer", () => {
  it("cascades tools, primitives, access, oauth flows, mappings and materialized files", async () => {
    const server = await createServer(hub.id, {
      name: "Doomed",
      command: "node",
    });
    const file = createHubFile(hub.id, {
      name: "config.json",
      contentBase64: Buffer.from('{"ok":true}').toString("base64"),
    });
    createMapping(hub.id, {
      serverId: server.id,
      fileId: file.id,
      envName: "CONFIG_FILE",
    });
    const materialized = materializeServerFiles({ id: server.id, hubId: hub.id });
    expect(fs.existsSync(materialized.CONFIG_FILE)).toBe(true);
    const runDir = path.join(getConfig().dataDir, "run", server.id);
    expect(fs.existsSync(runDir)).toBe(true);
    insertTool(server.id, "echo");
    const now = Date.now();
    getDb()
      .prepare(
        "INSERT INTO server_primitives (id, serverId, kind, name, payloadJson, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .run("prim-del", server.id, "prompt", "p", "{}", now, now);
    getDb()
      .prepare(
        "INSERT INTO server_access (id, hubId, serverId, userId, createdAt) VALUES (?, ?, ?, ?, ?)",
      )
      .run("access-del", hub.id, server.id, owner.id, now);
    getDb()
      .prepare(
        "INSERT INTO oauth_flows (state, hubId, serverId, createdAt) VALUES (?, ?, ?, ?)",
      )
      .run("state-del", hub.id, server.id, now);

    await deleteServer(hub.id, server.id);

    expect(getDb().prepare("SELECT 1 FROM servers WHERE id = ?").get(server.id)).toBeUndefined();
    expect(
      getDb().prepare("SELECT 1 FROM server_tools WHERE serverId = ?").get(server.id),
    ).toBeUndefined();
    expect(
      getDb().prepare("SELECT 1 FROM server_primitives WHERE serverId = ?").get(server.id),
    ).toBeUndefined();
    expect(
      getDb().prepare("SELECT 1 FROM server_access WHERE serverId = ?").get(server.id),
    ).toBeUndefined();
    expect(
      getDb().prepare("SELECT 1 FROM oauth_flows WHERE serverId = ?").get(server.id),
    ).toBeUndefined();
    expect(
      getDb().prepare("SELECT 1 FROM server_file_mappings WHERE serverId = ?").get(server.id),
    ).toBeUndefined();
    expect(fs.existsSync(runDir)).toBe(false);
    expect(
      getDb().prepare("SELECT COUNT(*) AS count FROM hub_files WHERE id = ?").get(file.id),
    ).toEqual({ count: 1 });
    await expect(deleteServer(hub.id, server.id)).rejects.toThrow(NotFoundError);
  });
});
