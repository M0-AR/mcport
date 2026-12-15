import { requireApiSession } from "@/lib/api-auth";
import { jsonError } from "@/lib/http";
import { revokeApiKey } from "@/lib/keys";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, { params }: Context) {
  try {
    const { hub } = await requireApiSession();
    const { id } = await params;
    const key = revokeApiKey(hub.id, id);
    return Response.json({ key });
  } catch (error) {
    return jsonError(error);
  }
}
