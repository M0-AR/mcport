import { randomId, sha256Hex, stableStringify } from "./crypto";
import { getDb, type ServerRow, type ToolRow } from "./db";
import { logEvent } from "./logs";
import { cleanError, listUpstreamTools } from "./mcp-upstream";

export type DiscoveryResult = {
  ok: boolean;
  tools: number;
  added: number;
  changed: number;
  removed: number;
  error?: string;
};

type NormalizedTool = {
  name: string;
  description: string | null;
  inputSchemaJson: string;
  annotationsJson: string | null;
  hash: string;
};

export async function discoverServer(
  server: ServerRow,
): Promise<DiscoveryResult> {
  const db = getDb();

  try {
    const tools = await listUpstreamTools(server);

    const normalized: NormalizedTool[] = tools.map((tool) => {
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
      message: `${normalized.length} tools (${counts.added} new, ${counts.changed} changed, ${counts.removed} removed)`,
      meta: counts,
    });
    return { ok: true, tools: normalized.length, ...counts };
  } catch (error) {
    const message = cleanError(error).slice(0, 1000);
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
      error: message,
    };
  }
}
