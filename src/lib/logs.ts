import { stableStringify } from "./crypto";
import { getDb, type LogRow } from "./db";

export type LogLevel = "info" | "warn" | "error";
export type LogSource = "gateway" | "playground" | "server" | "auth";

export type LogInput = {
  hubId?: string | null;
  level?: LogLevel;
  source: LogSource;
  serverId?: string | null;
  toolName?: string | null;
  event: string;
  message?: string | null;
  meta?: unknown;
  durationMs?: number | null;
};

function truncate(value: string | null, max: number): string | null {
  if (value === null) return null;
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

export function logEvent(input: LogInput): void {
  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO logs (hubId, level, source, serverId, toolName, event, message, metaJson, durationMs, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      input.hubId ?? null,
      input.level ?? "info",
      input.source,
      input.serverId ?? null,
      input.toolName ?? null,
      input.event,
      truncate(input.message ?? null, 1000),
      input.meta === undefined ? null : stableStringify(input.meta),
      input.durationMs ?? null,
      Date.now(),
    );
  } catch {
    return;
  }
}

export type LogView = Omit<LogRow, "metaJson"> & { meta: unknown };

export function listLogs(
  hubId: string,
  filters: {
    limit?: number;
    level?: string;
    source?: string;
    serverIds?: Set<string> | null;
  } = {},
): LogView[] {
  const db = getDb();
  const clauses = ["hubId = ?"];
  const params: unknown[] = [hubId];
  if (filters.level) {
    clauses.push("level = ?");
    params.push(filters.level);
  }
  if (filters.source) {
    clauses.push("source = ?");
    params.push(filters.source);
  }
  if (filters.serverIds) {
    const ids = [...filters.serverIds];
    if (ids.length === 0) {
      clauses.push("serverId IS NULL");
    } else {
      clauses.push(
        `(serverId IS NULL OR serverId IN (${ids.map(() => "?").join(", ")}))`,
      );
      params.push(...ids);
    }
  }
  const limit = Math.min(Math.max(filters.limit ?? 100, 1), 500);
  const rows = db
    .prepare(
      `SELECT * FROM logs WHERE ${clauses.join(" AND ")} ORDER BY id DESC LIMIT ?`,
    )
    .all(...params, limit) as LogRow[];
  return rows.map(({ metaJson, ...row }) => {
    let meta: unknown = null;
    if (metaJson) {
      try {
        meta = JSON.parse(metaJson);
      } catch {
        meta = metaJson;
      }
    }
    return { ...row, meta };
  });
}
