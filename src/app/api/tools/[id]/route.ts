import { requireHubManager } from "@/lib/access";
import { requireApiSession } from "@/lib/api-auth";
import { getDb, type ToolRow } from "@/lib/db";
import { InputError } from "@/lib/errors";
import { jsonError, readJson } from "@/lib/http";
import { logEvent } from "@/lib/logs";
import { getToolForHub, serializeTool } from "@/lib/servers";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { user, hub } = await requireApiSession();
    requireHubManager(user.id, hub);
    const { id } = await params;
    const body = await readJson(request);
    const { tool, server } = getToolForHub(hub.id, id);

    const sets: string[] = [];
    const values: unknown[] = [];
    const meta: Record<string, unknown> = {};

    if (body.enabled !== undefined) {
      if (typeof body.enabled !== "boolean") {
        throw new InputError("enabled must be a boolean");
      }
      sets.push("enabled = ?");
      values.push(body.enabled ? 1 : 0);
      meta.enabled = body.enabled;
    }

    if (body.acknowledged !== undefined) {
      if (body.acknowledged !== true) {
        throw new InputError("acknowledged must be true");
      }
      sets.push("changed = 0");
      meta.acknowledged = true;
    }

    if (sets.length === 0) {
      throw new InputError("Nothing to update");
    }

    sets.push("updatedAt = ?");
    values.push(Date.now());
    values.push(id);

    getDb()
      .prepare(`UPDATE server_tools SET ${sets.join(", ")} WHERE id = ?`)
      .run(...values);

    const updated = getDb()
      .prepare("SELECT * FROM server_tools WHERE id = ?")
      .get(id) as ToolRow;

    logEvent({
      hubId: hub.id,
      source: "server",
      serverId: server.id,
      toolName: tool.name,
      event: "tool_updated",
      message: `${tool.name}: ${Object.entries(meta)
        .map(([key, value]) => `${key}=${String(value)}`)
        .join(", ")}`,
      meta,
    });

    return Response.json({ tool: serializeTool(updated) });
  } catch (error) {
    return jsonError(error);
  }
}
