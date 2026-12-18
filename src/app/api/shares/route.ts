import { requireHubManager } from "@/lib/access";
import { requireApiSession } from "@/lib/api-auth";
import { jsonError, readJson } from "@/lib/http";
import { createShare, listShares, revokeShare } from "@/lib/shares";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { user, hub } = await requireApiSession();
    requireHubManager(user.id, hub);
    return Response.json({ shares: listShares(hub.id) });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    const body = await readJson(request);
    const result = createShare(user.id, hub, body.serverId);
    return Response.json(
      {
        share: result.share,
        sharePath: `/s/${result.token}`,
      },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    const url = new URL(request.url);
    const id = url.searchParams.get("id") ?? "";
    revokeShare(user.id, hub, id);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
