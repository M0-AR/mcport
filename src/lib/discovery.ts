import { randomId, sha256Hex, stableStringify } from "./crypto";
import { getDb, type PrimitiveKind, type ServerRow, type ToolRow } from "./db";
import { logEvent } from "./logs";
import {
  cleanError,
  listUpstreamCatalog,
  type UpstreamCatalog,
} from "./mcp-upstream";

export type DiscoveryResult = {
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

type NormalizedTool = {
  name: string;
  description: string | null;
  inputSchemaJson: string;
  annotationsJson: string | null;
  hash: string;
};

type NormalizedPrimitive = {
  kind: PrimitiveKind;
  name: string;
  description: string | null;
  payloadJson: string;
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

function text(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

function normalizePrimitives(
  catalog: UpstreamCatalog,
): NormalizedPrimitive[] {
  const out: NormalizedPrimitive[] = [];

  for (const item of catalog.resources) {
    const value = asRecord(item);
    out.push({
      kind: "resource",
      name: text(value.name) ?? text(value.uri) ?? "resource",
      description: text(value.description),
      payloadJson: JSON.stringify(item),
    });
  }

  for (const item of catalog.resourceTemplates) {
    const value = asRecord(item);
    out.push({
      kind: "resource_template",
      name: text(value.name) ?? text(value.uriTemplate) ?? "template",
      description: text(value.description),
      payloadJson: JSON.stringify(item),
    });
  }

  for (const item of catalog.prompts) {
    const value = asRecord(item);
    out.push({
      kind: "prompt",
      name: text(value.name) ?? "prompt",
      description: text(value.description),
      payloadJson: JSON.stringify(item),
    });
  }

  return out;
}

export async function discoverServer(
  server: ServerRow,
): Promise<DiscoveryResult> {
  const db = getDb();

  try {
    const catalog = await listUpstreamCatalog(server);

    const normalized: NormalizedTool[] = catalog.tools.map((tool) => {
      const title = (tool as { title?: string }).title ?? null;
      const inputSchema = tool.inputSchema ?? {
        type: "object",
        additionalProperties: true,
      };
      const annotations = tool.annotations ?? null;
      const description = tool.description ?? null;
      return {
        name: tool.name,
        description,
        inputSchemaJson: JSON.stringify(inputSchema),
        annotationsJson: annotations ? JSON.stringify(annotations) : null,
        hash: sha256Hex(
          stableStringify({
            name: tool.name,
            title,
            description,
            inputSchema,
            annotations,
          }),
        ),
      };
    });

    const primitives = normalizePrimitives(catalog);

    const existing = db
      .prepare("SELECT * FROM server_tools WHERE serverId = ?")
      .all(server.id) as ToolRow[];
    const existingByName = new Map(existing.map((row) => [row.name, row]));

    const apply = db.transaction(() => {
      const now = Date.now();
      let added = 0;
      let changed = 0;
      let removed = 0;
      const seen = new Set<string>();

      const insertTool = db.prepare(
        `INSERT INTO server_tools (id, serverId, name, description, inputSchemaJson, annotationsJson, hash, enabled, changed, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`,
      );
      const updateTool = db.prepare(
        `UPDATE server_tools SET description = ?, inputSchemaJson = ?, annotationsJson = ?, hash = ?, changed = 1, updatedAt = ?
         WHERE id = ?`,
      );
      const deleteTool = db.prepare("DELETE FROM server_tools WHERE id = ?");

      for (const tool of normalized) {
        seen.add(tool.name);
        const previous = existingByName.get(tool.name);
        if (!previous) {
          insertTool.run(
            randomId(),
            server.id,
            tool.name,
            tool.description,
            tool.inputSchemaJson,
            tool.annotationsJson,
            tool.hash,
            now,
            now,
          );
          added += 1;
        } else if (previous.hash !== tool.hash) {
          updateTool.run(
            tool.description,
            tool.inputSchemaJson,
            tool.annotationsJson,
            tool.hash,
            now,
            previous.id,
          );
          changed += 1;
        }
      }

      for (const previous of existing) {
        if (!seen.has(previous.name)) {
          deleteTool.run(previous.id);
          removed += 1;
        }
      }

      db.prepare("DELETE FROM server_primitives WHERE serverId = ?").run(
        server.id,
      );
      const insertPrimitive = db.prepare(
        `INSERT INTO server_primitives (id, serverId, kind, name, description, payloadJson, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const primitive of primitives) {
        insertPrimitive.run(
          randomId(),
          server.id,
          primitive.kind,
          primitive.name,
          primitive.description,
          primitive.payloadJson,
          now,
          now,
        );
      }

      db.prepare(
        "UPDATE servers SET lastError = NULL, lastDiscoveredAt = ? WHERE id = ?",
      ).run(now, server.id);

      return { added, changed, removed };
    });

    const counts = apply();
    logEvent({
      hubId: server.hubId,
      source: "server",
      serverId: server.id,
      event: "tools_discovered",
      message: `${normalized.length} tools (${counts.added} new, ${counts.changed} changed, ${counts.removed} removed), ${primitives.length} resources and prompts`,
      meta: counts,
    });
    return {
      ok: true,
      tools: normalized.length,
      ...counts,
      resources: catalog.resources.length,
      resourceTemplates: catalog.resourceTemplates.length,
      prompts: catalog.prompts.length,
    };
  } catch (error) {
    const raw = cleanError(error);
    const message = /401|unauthorized/i.test(raw)
      ? `Authentication required. Open the Authentication tab to connect OAuth, then run Discover again. (${raw.slice(0, 300)})`
      : raw.slice(0, 1000);
    db.prepare(
      "UPDATE servers SET lastError = ?, lastDiscoveredAt = ? WHERE id = ?",
    ).run(message, Date.now(), server.id);
    logEvent({
      hubId: server.hubId,
      source: "server",
      serverId: server.id,
      level: "error",
      event: "discovery_failed",
      message,
    });
    return {
      ok: false,
      tools: 0,
      added: 0,
      changed: 0,
      removed: 0,
      resources: 0,
      resourceTemplates: 0,
      prompts: 0,
      error: message,
    };
  }
}
