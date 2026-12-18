import { LogsClient } from "@/components/logs-client";
import { accessibleServerIds } from "@/lib/access";
import { getActiveHub } from "@/lib/hubs";
import { listLogs } from "@/lib/logs";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const LEVELS = new Set(["info", "warn", "error"]);
const SOURCES = new Set(["gateway", "playground", "server", "auth"]);

function single(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default async function LogsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const hub = await getActiveHub(user.id);
  const params = await searchParams;
  const rawLevel = single(params.level);
  const rawSource = single(params.source);
  const level = LEVELS.has(rawLevel) ? rawLevel : "";
  const source = SOURCES.has(rawSource) ? rawSource : "";
  const logs = listLogs(hub.id, {
    level: level || undefined,
    source: source || undefined,
    limit: 200,
    serverIds: accessibleServerIds(user.id, hub),
  });
  return <LogsClient logs={logs} level={level} source={source} />;
}
