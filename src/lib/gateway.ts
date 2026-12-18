import {
  McpServer,
  createMcpHandler,
  fromJsonSchema,
  type CallToolResult,
  type JsonSchemaType,
  type ToolAnnotations,
} from "@modelcontextprotocol/server";
import type { Tool } from "@modelcontextprotocol/client";
import { getDb, type ServerRow, type ToolRow } from "./db";
import { logEvent } from "./logs";
import { callUpstreamTool, cleanError } from "./mcp-upstream";

export type ToolBinding = {
  tool: ToolRow;
  server: ServerRow;
};

export function exposedToolName(serverSlug: string, toolName: string): string {
  return `${serverSlug}__${toolName}`;
}

export function listToolBindings(
  hubId: string,
  allowedServerIds?: Set<string> | null,
): ToolBinding[] {
  const db = getDb();
  const servers = (
    db
      .prepare("SELECT * FROM servers WHERE hubId = ? ORDER BY createdAt ASC")
      .all(hubId) as ServerRow[]
  ).filter(
    (server) =>
      !(allowedServerIds instanceof Set) || allowedServerIds.has(server.id),
  );
  const byId = new Map(servers.map((server) => [server.id, server]));
  const tools = db
    .prepare(
      `SELECT t.* FROM server_tools t
       JOIN servers s ON s.id = t.serverId
       WHERE s.hubId = ?
       ORDER BY t.name COLLATE NOCASE ASC`,
    )
    .all(hubId) as ToolRow[];
  const bindings: ToolBinding[] = [];
  for (const tool of tools) {
    const server = byId.get(tool.serverId);
    if (server) bindings.push({ tool, server });
  }
  return bindings;
}

function parseSchema(row: ToolRow): JsonSchemaType {
  let schema: unknown;
  try {
    schema = JSON.parse(row.inputSchemaJson || "{}");
  } catch {
    schema = {};
  }
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) {
    schema = {};
  }
  const record = schema as Record<string, unknown>;
  if (!record.type) record.type = "object";
  return record as unknown as JsonSchemaType;
}

function parseAnnotations(row: ToolRow): ToolAnnotations | undefined {
  if (!row.annotationsJson) return undefined;
  try {
    const parsed: unknown = JSON.parse(row.annotationsJson);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as ToolAnnotations;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function toolInputSchema(row: ToolRow): JsonSchemaType {
  return parseSchema(row);
}

export function describeTool(row: ToolRow): Tool {
  return {
    name: row.name,
    description: row.description ?? undefined,
    inputSchema: parseSchema(row) as Tool["inputSchema"],
    annotations: parseAnnotations(row),
  };
}

function inputSchemaFor(row: ToolRow) {
  try {
    return fromJsonSchema(parseSchema(row));
  } catch {
    return fromJsonSchema({
      type: "object",
      additionalProperties: true,
    } as unknown as JsonSchemaType);
  }
}

export type CallerIdentity = { id: string; label: string };

export async function executeToolCall(options: {
  hubId: string;
  server: ServerRow;
  tool: ToolRow;
  args: Record<string, unknown>;
  source: "gateway" | "playground";
  exposedName?: string;
  caller?: CallerIdentity;
}): Promise<CallToolResult> {
  const { hubId, server, tool, args, source } = options;
  const attribution = options.caller
    ? { apiKeyId: options.caller.id, apiKeyLabel: options.caller.label }
    : {};
  const started = Date.now();
  const argKeys = Object.keys(args).sort();
  try {
    const result = (await callUpstreamTool(
      server,
      tool.name,
      args,
    )) as unknown as CallToolResult;
    const isError = Boolean(result.isError);
    logEvent({
      hubId,
      source,
      level: isError ? "warn" : "info",
      serverId: server.id,
      toolName: tool.name,
      event: "tool_call",
      message: isError ? "Tool returned an error result" : "Tool call succeeded",
      meta: {
        argKeys,
        isError,
        exposedName: options.exposedName ?? null,
        ...attribution,
      },
      durationMs: Date.now() - started,
    });
    return result;
  } catch (error) {
    const message = cleanError(error).slice(0, 1000);
    logEvent({
      hubId,
      source,
      level: "error",
      serverId: server.id,
      toolName: tool.name,
      event: "tool_call_failed",
      message,
      meta: {
        argKeys,
        exposedName: options.exposedName ?? null,
        ...attribution,
      },
      durationMs: Date.now() - started,
    });
    return {
      isError: true,
      content: [{ type: "text", text: message }],
    };
  }
}

export function createGatewayHandler(
  hubId: string,
  allowedServerIds: Set<string> | null,
  caller?: CallerIdentity,
) {
  return createMcpHandler(
    async () => {
      const mcp = new McpServer({ name: "mcport", version: "0.1.0" });
      const bindings = listToolBindings(hubId, allowedServerIds).filter(
        ({ server, tool }) => server.enabled && tool.enabled,
      );
      for (const { server, tool } of bindings) {
        const name = exposedToolName(server.slug, tool.name);
        mcp.registerTool(
          name,
          {
            description: tool.description ?? undefined,
            inputSchema: inputSchemaFor(tool),
            annotations: parseAnnotations(tool),
          },
          async (args) => {
            const input: Record<string, unknown> =
              args && typeof args === "object" && !Array.isArray(args)
                ? (args as Record<string, unknown>)
                : {};
            return executeToolCall({
              hubId,
              server,
              tool,
              args: input,
              source: "gateway",
              exposedName: name,
              caller,
            });
          },
        );
      }
      return mcp;
    },
    {
      legacy: "stateless",
      onerror: (error: Error) => {
        logEvent({
          hubId,
          source: "gateway",
          level: "error",
          event: "gateway_error",
          message: cleanError(error).slice(0, 1000),
        });
      },
    },
  );
}
