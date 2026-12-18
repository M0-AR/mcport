import { requireHubManager } from "@/lib/access";
import { requireApiSession } from "@/lib/api-auth";
import { discoverServer } from "@/lib/discovery";
import { jsonError } from "@/lib/http";
import {
  getServerRow,
  getServerWithCounts,
  listToolsForServer,
  serializeServer,
  serializeTool,
} from "@/lib/servers";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Context) {
  try {
    const { user, hub } = await requireApiSession();
    requireHubManager(user.id, hub);
    const { id } = await params;
    const server = getServerRow(hub.id, id);
    const discovery = await discoverServer(server);
    const row = getServerWithCounts(hub.id, id)!;
    return Response.json({
      discovery,
      server: serializeServer(row),
      tools: listToolsForServer(id).map(serializeTool),
    });
  } catch (error) {
    return jsonError(error);
  }
}
