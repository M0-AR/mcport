import { accessibleServerIds } from "@/lib/access";
import { getConfig } from "@/lib/config";
import { createGatewayHandler } from "@/lib/gateway";
import { authenticateApiKey } from "@/lib/keys";
import { logEvent } from "@/lib/logs";
import { cleanError } from "@/lib/mcp-upstream";

export const runtime = "nodejs";

const RATE_LIMIT = 300;
const RATE_WINDOW_MS = 60_000;
const buckets = new Map<string, { count: number; resetAt: number }>();

function rateLimited(keyId: string): boolean {
  const now = Date.now();
  if (buckets.size > 1000) buckets.clear();
  const bucket = buckets.get(keyId);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(keyId, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  if (bucket.count >= RATE_LIMIT) return true;
  bucket.count += 1;
  return false;
}

function isLoopbackHost(host: string): boolean {
  const name = host.split(":")[0].toLowerCase();
  return name === "localhost" || name === "127.0.0.1" || name === "[::1]";
}

function allowedHosts(request: Request): Set<string> {
  const hosts = new Set<string>();
  try {
    hosts.add(new URL(getConfig().appUrl).host.toLowerCase());
  } catch {
    hosts.add("localhost");
  }
  const host = request.headers.get("host");
  if (host && isLoopbackHost(host)) hosts.add(host.toLowerCase());
  return hosts;
}

function transportRejection(request: Request): Response | null {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    return Response.json(
      {
        jsonrpc: "2.0",
        error: { code: -32600, message: "Content-Type must be application/json" },
      },
      { status: 400 },
    );
  }

  const hosts = allowedHosts(request);
  const host = request.headers.get("host");
  if (host && !hosts.has(host.toLowerCase())) {
    return Response.json(
      {
        jsonrpc: "2.0",
        error: { code: -32600, message: "Invalid Host header" },
      },
      { status: 421 },
    );
  }

  const origin = request.headers.get("origin");
  if (origin) {
    let originHost = "";
    try {
      originHost = new URL(origin).host.toLowerCase();
    } catch {
      originHost = "";
    }
    if (!originHost || !hosts.has(originHost)) {
      return Response.json(
        {
          jsonrpc: "2.0",
          error: { code: -32600, message: "Invalid Origin header" },
        },
        { status: 403 },
      );
    }
  }

  return null;
}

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
  const rejected = transportRejection(request);
  if (rejected) return rejected;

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

  if (rateLimited(resolved.key.id)) {
    logEvent({
      hubId: resolved.hub.id,
      source: "gateway",
      level: "warn",
      event: "rate_limited",
      message: `Rate limit exceeded for API key "${resolved.key.label}"`,
    });
    return Response.json(
      { error: "Rate limit exceeded. Try again shortly." },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }

  try {
    const handler = createGatewayHandler(
      resolved.hub.id,
      accessibleServerIds(
        resolved.key.createdBy ?? resolved.hub.userId,
        resolved.hub,
      ),
      {
        id: resolved.key.id,
        label: resolved.key.label,
      },
    );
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
