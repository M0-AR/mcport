import { requireHubManager } from "@/lib/access";
import { requireApiSession } from "@/lib/api-auth";
import { createMapping, deleteMapping } from "@/lib/files";
import { jsonError, readJson } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    requireHubManager(user.id, hub);
    const body = await readJson(request);
    const mapping = createMapping(hub.id, body);
    return Response.json({ mapping }, { status: 201 });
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
      return Response.json({ error: "Mapping id is required" }, { status: 400 });
    }
    deleteMapping(hub.id, id);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
