import {
  accessibleServerIds,
  requireHubManager,
} from "@/lib/access";
import { requireApiSession } from "@/lib/api-auth";
import { discoverServer } from "@/lib/discovery";
import { jsonError, readJson } from "@/lib/http";
import {
  createServer,
  getServerWithCounts,
  listServersWithCounts,
  listToolsForServer,
  serializeServer,
  serializeTool,
} from "@/lib/servers";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { user, hub } = await requireApiSession();
    const allowed = accessibleServerIds(user.id, hub);
    const servers = listServersWithCounts(hub.id).filter(
      (server) => allowed === null || allowed.has(server.id),
    );
    return Response.json({
      servers: servers.map(serializeServer),
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    requireHubManager(user.id, hub);
    const body = await readJson(request);
    const created = await createServer(hub.id, body);
    const discovery = await discoverServer(created);
    const row = getServerWithCounts(hub.id, created.id)!;
    return Response.json(
      {
        server: serializeServer(row),
        tools: listToolsForServer(created.id).map(serializeTool),
        discovery,
      },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(error);
  }
}
