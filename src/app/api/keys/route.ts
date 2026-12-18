import { isHubManager } from "@/lib/access";
import { requireApiSession } from "@/lib/api-auth";
import { getHubRole } from "@/lib/hubs";
import { jsonError, readJson } from "@/lib/http";
import { createApiKey, listApiKeys } from "@/lib/keys";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { user, hub } = await requireApiSession();
    const manager = isHubManager(getHubRole(user.id, hub));
    return Response.json({
      keys: listApiKeys(hub.id, manager ? undefined : user.id),
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    const body = await readJson(request);
    const created = createApiKey(user.id, hub.id, body);
    return Response.json(created, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
