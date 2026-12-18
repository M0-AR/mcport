"use client";

import { Loader2, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge, EmptyState, btn, surfaceClass } from "@/components/ui";
import { apiFetch } from "@/lib/client";
import { formatDateTime, formatDuration } from "@/lib/format";
import type { LogEntry } from "@/lib/types";

function levelTone(level: string): "red" | "amber" | "zinc" {
  if (level === "error") return "red";
  if (level === "warn") return "amber";
  return "zinc";
}

export function PlaygroundLogs() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    apiFetch<{ logs: LogEntry[] }>("/api/logs?source=playground&limit=200")
      .then((data) => {
        if (!cancelled) {
          setLogs(data.logs);
          setError(null);
        }
      })
      .catch((caught) => {
        if (!cancelled) {
          setError(
            caught instanceof Error ? caught.message : "Could not load logs",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [nonce]);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-xs text-zinc-500">
          Tool calls made from the LLM playground and tool tester.
        </p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            setNonce((value) => value + 1);
          }}
          disabled={loading}
          className={btn.secondary}
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          Refresh
        </button>
      </div>

      {error ? (
        <div className="mb-4 rounded-lg border border-red-900/70 bg-red-950/40 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      ) : null}

      {!loading && logs.length === 0 ? (
        <EmptyState
          title="No playground calls yet"
          description="Run the LLM session or the tool tester and calls will appear here."
        />
      ) : (
        <div className={`${surfaceClass} divide-y divide-zinc-800/70`}>
          {logs.map((log) => (
            <div key={log.id} className="px-5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={levelTone(log.level)}>{log.level}</Badge>
                <span className="font-mono text-xs text-zinc-200">
                  {log.event}
                </span>
                {log.toolName ? (
                  <span className="font-mono text-xs text-emerald-300">
                    {log.toolName}
                  </span>
                ) : null}
                {log.durationMs !== null ? (
                  <span className="font-mono text-[11px] text-zinc-500">
                    {formatDuration(log.durationMs)}
                  </span>
                ) : null}
                <span className="ml-auto text-[11px] text-zinc-500">
                  {formatDateTime(log.createdAt)}
                </span>
              </div>
              {log.message ? (
                <p className="mt-1 text-xs text-zinc-400">{log.message}</p>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
