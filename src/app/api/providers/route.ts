import { requireHubManager } from "@/lib/access";
import { requireApiSession } from "@/lib/api-auth";
import { jsonError, readJson } from "@/lib/http";
import {
  deleteProviderKey,
  listProviderKeys,
  saveProviderKey,
} from "@/lib/providers";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { hub } = await requireApiSession();
    return Response.json({ keys: listProviderKeys(hub.id) });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    requireHubManager(user.id, hub);
    const body = await readJson(request);
    const key = saveProviderKey(hub.id, body.provider, body.key);
    return Response.json({ key }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    requireHubManager(user.id, hub);
    const url = new URL(request.url);
    deleteProviderKey(hub.id, url.searchParams.get("provider"));
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
