import { requireHubManager } from "@/lib/access";
import { requireApiSession } from "@/lib/api-auth";
import { jsonError } from "@/lib/http";
import { listServersWithCounts, serializeServer } from "@/lib/servers";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { user, hub } = await requireApiSession();
    requireHubManager(user.id, hub);
    const servers = listServersWithCounts(hub.id).map(serializeServer);
    const payload = {
      version: 1,
      exportedAt: Date.now(),
      servers: servers.map((server) => ({
        name: server.name,
        transport: server.transport,
        command: server.command,
        args: server.args,
        url: server.url,
        envKeys: server.envKeys,
        headerKeys: server.headerKeys,
        oauthClientId: server.oauthClientId,
        oauthScopes: server.oauthScopes,
        notes: server.notes,
        customInstructions: server.customInstructions,
        enabled: server.enabled,
      })),
    };
    return new Response(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": 'attachment; filename="mcport-servers.json"',
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
