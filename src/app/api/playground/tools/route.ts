import { requireApiSession } from "@/lib/api-auth";
import {
  exposedToolName,
  listToolBindings,
  toolInputSchema,
} from "@/lib/gateway";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { hub } = await requireApiSession();
    const tools = listToolBindings(hub.id).map(({ tool, server }) => ({
      id: tool.id,
      name: tool.name,
      exposedName: exposedToolName(server.slug, tool.name),
      description: tool.description,
      inputSchema: toolInputSchema(tool),
      enabled: Boolean(tool.enabled),
      changed: Boolean(tool.changed),
      serverId: server.id,
      serverName: server.name,
      serverSlug: server.slug,
      serverEnabled: Boolean(server.enabled),
    }));
    return Response.json({ tools });
  } catch (error) {
    return jsonError(error);
  }
}
