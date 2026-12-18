import {
  isHubManager,
  listServerAccessUserIds,
  requireHubManager,
  setServerAccess,
} from "@/lib/access";
import { requireApiSession } from "@/lib/api-auth";
import { jsonError, readJson } from "@/lib/http";
import { getServerRow } from "@/lib/servers";
import { listMembers } from "@/lib/teams";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const { user, hub } = await requireApiSession();
    requireHubManager(user.id, hub);
    const { id } = await params;
    getServerRow(hub.id, id);
    const granted = new Set(listServerAccessUserIds(id));
    const members = listMembers(hub.id)
      .filter((member) => !isHubManager(member.role))
      .map((member) => ({
        userId: member.userId,
        email: member.email,
        name: member.name,
        allowed: granted.has(member.userId),
      }));
    return Response.json({ members });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(request: Request, { params }: Context) {
  try {
    const { user, hub } = await requireApiSession();
    const { id } = await params;
    const body = await readJson(request);
    setServerAccess(user.id, hub, id, body.userId, body.allowed);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
