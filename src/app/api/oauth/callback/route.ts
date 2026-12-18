import { auth } from "@modelcontextprotocol/client";
import { getDb, type ServerRow } from "@/lib/db";
import { discoverServer } from "@/lib/discovery";
import { deleteOAuthFlow, DbOAuthProvider } from "@/lib/oauth";

export const runtime = "nodejs";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function page(message: string, success: boolean): Response {
  const script = success
    ? "window.opener && window.opener.location.reload(); setTimeout(() => window.close(), 600);"
    : "";
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8"><title>MCPort OAuth</title></head><body style="font-family:system-ui;padding:40px"><p>${escapeHtml(message)}</p><script>${script}</script></body></html>`,
    {
      status: success ? 200 : 400,
      headers: { "content-type": "text/html; charset=utf-8" },
    },
  );
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const iss = url.searchParams.get("iss") ?? undefined;
  if (!code || !state) {
    return page("Missing OAuth code or state.", false);
  }

  const flow = getDb()
    .prepare("SELECT state, hubId, serverId FROM oauth_flows WHERE state = ?")
    .get(state) as { state: string; hubId: string; serverId: string } | undefined;
  if (!flow) {
    return page("This OAuth flow is unknown or already used.", false);
  }

  const server = getDb()
    .prepare("SELECT * FROM servers WHERE id = ? AND hubId = ?")
    .get(flow.serverId, flow.hubId) as ServerRow | undefined;
  if (!server || !server.url) {
    deleteOAuthFlow(state);
    return page("Server not found.", false);
  }

  try {
    const provider = new DbOAuthProvider(
      flow.hubId,
      flow.serverId,
      url.origin,
      state,
    );
    await auth(provider, {
      serverUrl: server.url,
      authorizationCode: code,
      iss,
    });
    let discovered: number | null = null;
    try {
      const fresh = getDb()
        .prepare("SELECT * FROM servers WHERE id = ? AND hubId = ?")
        .get(flow.serverId, flow.hubId) as ServerRow | undefined;
      if (fresh) {
        const result = await discoverServer(fresh);
        if (result.ok) discovered = result.tools;
      }
    } catch {
      discovered = null;
    }
    deleteOAuthFlow(state);
    return page(
      discovered !== null
        ? `Authentication complete. Discovered ${discovered} tools. This window will close.`
        : "Authentication complete. This window will close.",
      true,
    );
  } catch (error) {
    deleteOAuthFlow(state);
    const message = error instanceof Error ? error.message : "OAuth failed";
    return page(`Authentication failed: ${message}`, false);
  }
}
