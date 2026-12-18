import { requireApiSession } from "@/lib/api-auth";
import { jsonError, readJson } from "@/lib/http";
import {
  changeRole,
  createInvite,
  listInvites,
  listMembers,
  removeMember,
  requireTeamManager,
  revokeInvite,
} from "@/lib/teams";
import { getHubRole } from "@/lib/hubs";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { user, hub } = await requireApiSession();
    const role = getHubRole(user.id, hub) ?? null;
    const canManage = role === "owner" || role === "admin";
    return Response.json({
      role,
      members: listMembers(hub.id),
      invites: canManage ? listInvites(hub.id) : [],
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    const body = await readJson(request);
    const result = createInvite(user, hub.id, body);
    return Response.json(
      {
        invite: result.invite,
        invitePath: `/invite/${result.token}`,
      },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    requireTeamManager(user.id, hub.id);
    const body = await readJson(request);
    const memberId = typeof body.memberId === "string" ? body.memberId : "";
    changeRole(user, hub.id, memberId, body.role);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    requireTeamManager(user.id, hub.id);
    const url = new URL(request.url);
    const memberId = url.searchParams.get("memberId");
    const inviteId = url.searchParams.get("inviteId");
    if (memberId) removeMember(user, hub.id, memberId);
    else if (inviteId) revokeInvite(user, hub.id, inviteId);
    else return Response.json({ error: "memberId or inviteId is required" }, { status: 400 });
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
