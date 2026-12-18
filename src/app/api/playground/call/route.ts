import { requireServerAccess } from "@/lib/access";
import { requireApiSession } from "@/lib/api-auth";
import { InputError } from "@/lib/errors";
import { executeToolCall } from "@/lib/gateway";
import { jsonError, readJson } from "@/lib/http";
import { getToolForHub } from "@/lib/servers";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    const body = await readJson(request);

    if (typeof body.toolId !== "string" || !body.toolId) {
      throw new InputError("toolId is required");
    }

    let args: Record<string, unknown> = {};
    if (body.arguments !== undefined && body.arguments !== null) {
      if (
        typeof body.arguments !== "object" ||
        Array.isArray(body.arguments)
      ) {
        throw new InputError("arguments must be a JSON object");
      }
      args = body.arguments as Record<string, unknown>;
    }

    const { tool, server } = getToolForHub(hub.id, body.toolId);
    requireServerAccess(user.id, hub, server.id);
    const startedAt = Date.now();
    const result = await executeToolCall({
      hubId: hub.id,
      server,
      tool,
      args,
      source: "playground",
    });
    return Response.json({ result, durationMs: Date.now() - startedAt });
  } catch (error) {
    return jsonError(error);
  }
}
