import { requireApiSession } from "@/lib/api-auth";
import { jsonError, readJson } from "@/lib/http";
import { createApiKey, listApiKeys } from "@/lib/keys";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { hub } = await requireApiSession();
    return Response.json({ keys: listApiKeys(hub.id) });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { hub } = await requireApiSession();
    const body = await readJson(request);
    const created = createApiKey(hub.id, body);
    return Response.json(created, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
