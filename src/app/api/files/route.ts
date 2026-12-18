import { requireHubManager } from "@/lib/access";
import { requireApiSession } from "@/lib/api-auth";
import { jsonError, readJson } from "@/lib/http";
import {
  MAX_FILES_PER_HUB,
  MAX_FILE_BYTES,
  createHubFile,
  deleteHubFile,
  listHubFiles,
  listMappingsForServer,
} from "@/lib/files";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    requireHubManager(user.id, hub);
    const serverId = new URL(request.url).searchParams.get("serverId");
    return Response.json({
      files: listHubFiles(hub.id),
      mappings: serverId ? listMappingsForServer(hub.id, serverId) : [],
      limits: { maxFileBytes: MAX_FILE_BYTES, maxFiles: MAX_FILES_PER_HUB },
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
    const file = createHubFile(hub.id, body);
    return Response.json({ file }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    requireHubManager(user.id, hub);
    const id = new URL(request.url).searchParams.get("id");
    if (!id) {
      return Response.json({ error: "File id is required" }, { status: 400 });
    }
    deleteHubFile(hub.id, id);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
