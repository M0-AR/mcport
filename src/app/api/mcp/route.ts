import { createGatewayHandler } from "@/lib/gateway";
import { authenticateApiKey } from "@/lib/keys";
import { logEvent } from "@/lib/logs";
import { cleanError } from "@/lib/mcp-upstream";

export const runtime = "nodejs";

function unauthorized(hubId: string | null, message: string, reason: string): Response {
  logEvent({
    hubId,
    source: "gateway",
    level: "warn",
    event: "auth_failed",
    message: reason,
  });
  return Response.json(
    { error: message },
    {
      status: 401,
      headers: { "WWW-Authenticate": 'Bearer realm="mcport"' },
    },
  );
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export async function POST(request: Request): Promise<Response> {
  const token = extractBearerToken(request);
  if (!token) {
    return unauthorized(
      null,
      "Authorization header with Bearer token is required",
      "Missing or malformed Authorization header",
    );
  }

  let resolved: ReturnType<typeof authenticateApiKey>;
  try {
    resolved = authenticateApiKey(token);
  } catch (error) {
    logEvent({
      source: "gateway",
      level: "error",
      event: "gateway_error",
      message: cleanError(error).slice(0, 1000),
    });
    return Response.json({ error: "Gateway error" }, { status: 500 });
  }

  if (!resolved) {
    return unauthorized(null, "Invalid or revoked API key", "Invalid or revoked API key");
  }

  try {
    const handler = createGatewayHandler(resolved.hub.id);
    return await handler.fetch(request);
  } catch (error) {
    const message = cleanError(error).slice(0, 1000);
    logEvent({
      hubId: resolved.hub.id,
      source: "gateway",
      level: "error",
      event: "gateway_request_failed",
      message,
    });
    return Response.json({ error: "Gateway error" }, { status: 500 });
  }
}
