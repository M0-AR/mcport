import { accessibleServerIds } from "@/lib/access";
import { requireApiSession } from "@/lib/api-auth";
import { jsonError } from "@/lib/http";
import { listLogs } from "@/lib/logs";

export const runtime = "nodejs";

const LEVELS = new Set(["info", "warn", "error"]);
const SOURCES = new Set(["gateway", "playground", "server", "auth"]);

export async function GET(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    const url = new URL(request.url);
    const level = url.searchParams.get("level") ?? undefined;
    const source = url.searchParams.get("source") ?? undefined;
    const rawLimit = Number(url.searchParams.get("limit") ?? "100");
    const limit = Number.isFinite(rawLimit) ? rawLimit : 100;
    const logs = listLogs(hub.id, {
      level: level && LEVELS.has(level) ? level : undefined,
      source: source && SOURCES.has(source) ? source : undefined,
      limit,
      serverIds: accessibleServerIds(user.id, hub),
    });
    return Response.json({ logs });
  } catch (error) {
    return jsonError(error);
  }
}
