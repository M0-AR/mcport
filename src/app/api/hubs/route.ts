import { requireApiSession } from "@/lib/api-auth";
import {
  createHub,
  deleteHub,
  listHubs,
  renameHub,
  setActiveHub,
} from "@/lib/hubs";
import { jsonError, readJson } from "@/lib/http";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { user, hub } = await requireApiSession();
    return Response.json({ hubs: listHubs(user.id), activeHubId: hub.id });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user } = await requireApiSession();
    const body = await readJson(request);
    const hub = createHub(user.id, body.name);
    await setActiveHub(user.id, hub.id);
    return Response.json({ hub }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const { user } = await requireApiSession();
    const body = await readJson(request);
    const hub = await setActiveHub(user.id, body.hubId);
    return Response.json({ hub });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    const body = await readJson(request);
    const targetId =
      typeof body.hubId === "string" && body.hubId ? body.hubId : hub.id;
    const updated = renameHub(user.id, targetId, body.name);
    return Response.json({ hub: updated });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    const url = new URL(request.url);
    const hubId = url.searchParams.get("hubId") || hub.id;
    await deleteHub(user.id, hubId, url.searchParams.get("confirm"));
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
