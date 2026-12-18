import { auth } from "@modelcontextprotocol/client";
import { requireHubManager } from "@/lib/access";
import { requireApiSession } from "@/lib/api-auth";
import { InputError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { clearOAuthFlowsForServer, DbOAuthProvider } from "@/lib/oauth";
import { getServerRow } from "@/lib/servers";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    const { user, hub } = await requireApiSession();
    requireHubManager(user.id, hub);
    const { id } = await params;
    const server = getServerRow(hub.id, id);
    if (server.transport !== "http" || !server.url) {
      throw new InputError("OAuth only applies to HTTP servers");
    }
    const origin = new URL(request.url).origin;
    clearOAuthFlowsForServer(id);
    const provider = new DbOAuthProvider(hub.id, id, origin);
    const result = await auth(provider, { serverUrl: server.url });
    if (result === "REDIRECT") {
      const authorizationUrl = provider.getAuthorizationUrl();
      if (!authorizationUrl) {
        throw new Error("Authorization URL was not produced");
      }
      return Response.json({ authorizationUrl: authorizationUrl.toString() });
    }
    clearOAuthFlowsForServer(id);
    return Response.json({ authorized: true });
  } catch (error) {
    return jsonError(error);
  }
}
