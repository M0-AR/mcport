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
    const { hub } = await requireApiSession();
    return Response.json({
      servers: listServersWithCounts(hub.id).map(serializeServer),
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { hub } = await requireApiSession();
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
