import { requireApiSession } from "@/lib/api-auth";
import { jsonError, readJson } from "@/lib/http";
import { revokeApiKey, rotateApiKey, updateApiKey } from "@/lib/keys";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { user, hub } = await requireApiSession();
    const { id } = await params;
    const body = await readJson(request);
    if (body.rotate === true) {
      return Response.json(rotateApiKey(user.id, hub, id));
    }
    return Response.json({ key: updateApiKey(user.id, hub.id, id, body) });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  try {
    const { user, hub } = await requireApiSession();
    const { id } = await params;
    const key = revokeApiKey(user.id, hub, id);
    return Response.json({ key });
  } catch (error) {
    return jsonError(error);
  }
}
