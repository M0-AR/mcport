import {
  requireHubManager,
  requireServerAccess,
} from "@/lib/access";
import { requireApiSession } from "@/lib/api-auth";
import { NotFoundError } from "@/lib/errors";
import { jsonError, readJson } from "@/lib/http";
import {
  deleteServer,
  getServerWithCounts,
  listToolsForServer,
  serializeServer,
  serializeTool,
  updateServer,
} from "@/lib/servers";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const { user, hub } = await requireApiSession();
    const { id } = await params;
    requireServerAccess(user.id, hub, id);
    const row = getServerWithCounts(hub.id, id);
    if (!row) throw new NotFoundError("Server not found");
    return Response.json({
      server: serializeServer(row),
      tools: listToolsForServer(id).map(serializeTool),
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { user, hub } = await requireApiSession();
    requireHubManager(user.id, hub);
    const { id } = await params;
    const body = await readJson(request);
    const updated = await updateServer(hub.id, id, body);
    return Response.json({ server: serializeServer(updated) });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  try {
    const { user, hub } = await requireApiSession();
    requireHubManager(user.id, hub);
    const { id } = await params;
    await deleteServer(hub.id, id);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
