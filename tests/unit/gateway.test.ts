import { beforeEach, describe, expect, it } from "vitest";
import { getDb, type Hub } from "@/lib/db";
import {
  describeTool,
  executeToolCall,
  exposedToolName,
  listToolBindings,
  toolInputSchema,
} from "@/lib/gateway";
import { createHub } from "@/lib/hubs";
import { createServer, listToolsForServer } from "@/lib/servers";
import { createUser } from "./helpers";

let owner: { id: string };
let hub: Hub;

beforeEach(() => {
  owner = createUser();
  hub = createHub(owner.id, "Gateway Hub");
});

function addTool(
  serverId: string,
  name: string,
  options: {
    inputSchemaJson?: string;
    annotationsJson?: string | null;
    enabled?: number;
    hash?: string;
  } = {},
) {
  const now = Date.now();
  getDb()
    .prepare(
      `INSERT INTO server_tools (id, serverId, name, description, inputSchemaJson, annotationsJson, hash, enabled, changed, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    )
    .run(
      `tool-${serverId}-${name}`,
      serverId,
      name,
      `Description for ${name}`,
      options.inputSchemaJson ??
        JSON.stringify({ type: "object", properties: { text: { type: "string" } } }),
      options.annotationsJson === undefined
        ? JSON.stringify({ readOnlyHint: true })
        : options.annotationsJson,
      options.hash ?? "hash",
      options.enabled ?? 1,
      now,
      now,
    );
}

describe("exposedToolName", () => {
  it("prefixes the tool name with the server slug", () => {
    expect(exposedToolName("github", "list_issues")).toBe("github__list_issues");
  });
});

describe("listToolBindings", () => {
  it("returns all tools for a hub sorted by tool name", async () => {
    const a = await createServer(hub.id, { name: "A Server", command: "node" });
    const b = await createServer(hub.id, { name: "B Server", command: "node" });
    addTool(a.id, "zeta");
    addTool(a.id, "alpha");
    addTool(b.id, "middle");
    const bindings = listToolBindings(hub.id);
    expect(bindings.map((item) => item.tool.name)).toEqual([
      "alpha",
      "middle",
      "zeta",
    ]);
    expect(bindings.every((item) => item.server.slug)).toBe(true);
  });

  it("filters by allowed server ids and hub", async () => {
    const a = await createServer(hub.id, { name: "A Server", command: "node" });
    const b = await createServer(hub.id, { name: "B Server", command: "node" });
    addTool(a.id, "a_tool");
    addTool(b.id, "b_tool");
    const otherHub = createHub(owner.id, "Other Gateway Hub");
    const other = await createServer(otherHub.id, { name: "Other", command: "node" });
    addTool(other.id, "other_tool");

    expect(listToolBindings(hub.id, null).map((item) => item.tool.name)).toEqual([
      "a_tool",
      "b_tool",
    ]);
    expect(
      listToolBindings(hub.id, new Set([a.id])).map((item) => item.tool.name),
    ).toEqual(["a_tool"]);
    expect(listToolBindings(hub.id, new Set())).toEqual([]);
    expect(
      listToolBindings(hub.id, new Set([a.id, b.id, other.id])).map(
        (item) => item.tool.name,
      ),
    ).toEqual(["a_tool", "b_tool"]);
    expect(listToolBindings(otherHub.id).map((item) => item.tool.name)).toEqual([
      "other_tool",
    ]);
  });
});

describe("describeTool / toolInputSchema", () => {
  it("normalizes schemas and annotations", async () => {
    const server = await createServer(hub.id, { name: "Schemas", command: "node" });
    addTool(server.id, "no_type", {
      inputSchemaJson: JSON.stringify({ properties: { q: { type: "string" } } }),
      annotationsJson: null,
    });
    addTool(server.id, "broken", {
      inputSchemaJson: "{not-json",
      annotationsJson: "{also broken",
    });
    addTool(server.id, "array_annotations", {
      inputSchemaJson: JSON.stringify(["not", "an", "object"]),
      annotationsJson: JSON.stringify([1, 2]),
    });
    const tools = listToolsForServer(server.id);
    const byName = new Map(tools.map((tool) => [tool.name, tool]));

    const noType = byName.get("no_type")!;
    expect(toolInputSchema(noType)).toEqual({
      properties: { q: { type: "string" } },
      type: "object",
    });
    expect(describeTool(noType)).toEqual({
      name: "no_type",
      description: "Description for no_type",
      inputSchema: {
        properties: { q: { type: "string" } },
        type: "object",
      },
      annotations: undefined,
    });

    const broken = byName.get("broken")!;
    expect(toolInputSchema(broken)).toEqual({ type: "object" });
    expect(describeTool(broken).annotations).toBeUndefined();

    const weird = byName.get("array_annotations")!;
    expect(toolInputSchema(weird)).toEqual({ type: "object" });
    expect(describeTool(weird).annotations).toBeUndefined();
  });

  it("keeps valid annotations", async () => {
    const server = await createServer(hub.id, { name: "Annotated", command: "node" });
    addTool(server.id, "danger", {
      annotationsJson: JSON.stringify({ destructiveHint: true }),
    });
    const tool = listToolsForServer(server.id)[0];
    expect(describeTool(tool).annotations).toEqual({ destructiveHint: true });
  });
});

describe("executeToolCall failures", () => {
  it("returns an error result and logs the failed call with attribution", async () => {
    const server = await createServer(hub.id, {
      name: "Unreachable",
      transport: "http",
      url: "http://127.0.0.1:9/mcp",
    });
    addTool(server.id, "echo");
    const tool = listToolsForServer(server.id)[0];
    const serverRow = getDb()
      .prepare("SELECT * FROM servers WHERE id = ?")
      .get(server.id) as never;
    const result = await executeToolCall({
      hubId: hub.id,
      server: serverRow,
      tool,
      args: { text: "hi", z: 1 },
      source: "gateway",
      exposedName: "unreachable__echo",
      caller: { id: "key-1", label: "Test key" },
    });
    expect(result.isError).toBe(true);
    expect(result.content[0]).toMatchObject({ type: "text" });
    const log = getDb()
      .prepare(
        "SELECT * FROM logs WHERE serverId = ? AND event = 'tool_call_failed' ORDER BY id DESC",
      )
      .get(server.id) as {
      level: string;
      source: string;
      toolName: string;
      metaJson: string;
      durationMs: number;
    };
    expect(log.level).toBe("error");
    expect(log.source).toBe("gateway");
    expect(log.toolName).toBe("echo");
    const meta = JSON.parse(log.metaJson);
    expect(meta.argKeys).toEqual(["text", "z"]);
    expect(meta.exposedName).toBe("unreachable__echo");
    expect(meta.apiKeyId).toBe("key-1");
    expect(meta.apiKeyLabel).toBe("Test key");
    expect(log.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("omits attribution when no caller is provided", async () => {
    const server = await createServer(hub.id, {
      name: "Unreachable two",
      transport: "http",
      url: "http://127.0.0.1:9/mcp",
    });
    addTool(server.id, "ping_tool");
    const tool = listToolsForServer(server.id)[0];
    const serverRow = getDb()
      .prepare("SELECT * FROM servers WHERE id = ?")
      .get(server.id) as never;
    await executeToolCall({
      hubId: hub.id,
      server: serverRow,
      tool,
      args: {},
      source: "playground",
    });
    const log = getDb()
      .prepare(
        "SELECT * FROM logs WHERE serverId = ? AND event = 'tool_call_failed' ORDER BY id DESC",
      )
      .get(server.id) as { source: string; metaJson: string };
    expect(log.source).toBe("playground");
    const meta = JSON.parse(log.metaJson);
    expect(meta.apiKeyId).toBeUndefined();
    expect(meta.exposedName).toBeNull();
  });
});
