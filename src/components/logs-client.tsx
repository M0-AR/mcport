"use client";

import { Loader2, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import {
  Badge,
  EmptyState,
  PageHeader,
  btn,
  surfaceClass,
} from "@/components/ui";
import { formatDateTime, formatDuration } from "@/lib/format";
import type { LogEntry } from "@/lib/types";

const LEVELS = [
  { value: "", label: "All levels" },
  { value: "info", label: "Info" },
  { value: "warn", label: "Warn" },
  { value: "error", label: "Error" },
];

const SOURCES = [
  { value: "", label: "All sources" },
  { value: "gateway", label: "Gateway" },
  { value: "playground", label: "Playground" },
  { value: "server", label: "Server" },
  { value: "auth", label: "Auth" },
];

const selectClass =
  "w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-200 outline-none focus:border-emerald-500/60";

function levelTone(level: string): "red" | "amber" | "zinc" {
  if (level === "error") return "red";
  if (level === "warn") return "amber";
  return "zinc";
}

function sourceTone(source: string): "sky" | "amber" | "emerald" | "zinc" {
  if (source === "gateway") return "sky";
  if (source === "playground") return "emerald";
  if (source === "server") return "amber";
  return "zinc";
}

export function LogsClient({
  logs,
  level,
  source,
}: {
  logs: LogEntry[];
  level: string;
  source: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function applyFilter(next: { level?: string; source?: string }) {
    const nextLevel = next.level ?? level;
    const nextSource = next.source ?? source;
    const params = new URLSearchParams();
    if (nextLevel) params.set("level", nextLevel);
    if (nextSource) params.set("source", nextSource);
    const query = params.toString();
    startTransition(() => {
      router.push(query ? `/logs?${query}` : "/logs");
    });
  }

  function refresh() {
    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <div>
      <PageHeader
        title="Logs"
        description="Audit trail of gateway requests, tool calls, discovery runs, and key events. Stored locally in SQLite."
        actions={
          <button
            type="button"
            onClick={refresh}
            disabled={pending}
            className={btn.secondary}
          >
            {pending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Refresh
          </button>
        }
      />

      <div className={`${surfaceClass} mb-5 flex flex-wrap items-end gap-3 p-4`}>
        <div className="w-full sm:w-44">
          <label
            htmlFor="log-level"
            className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-zinc-500"
          >
            Level
          </label>
          <select
            id="log-level"
            value={level}
            onChange={(event) => applyFilter({ level: event.target.value })}
            className={selectClass}
          >
            {LEVELS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="w-full sm:w-44">
          <label
            htmlFor="log-source"
            className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-zinc-500"
          >
            Source
          </label>
          <select
            id="log-source"
            value={source}
            onChange={(event) => applyFilter({ source: event.target.value })}
            className={selectClass}
          >
            {SOURCES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <p className="ml-auto text-xs text-zinc-500">
          Showing {logs.length} latest {logs.length === 1 ? "event" : "events"}
        </p>
      </div>

      {logs.length === 0 ? (
        <EmptyState
          title="No log events match"
          description="Events appear here as soon as you add servers, create keys, or call tools through the gateway or playground. Try clearing the filters."
        />
      ) : (
        <div className={`${surfaceClass} divide-y divide-zinc-800/70`}>
          {logs.map((log) => {
            const hasMeta = log.meta !== null && log.meta !== undefined;
            const meta = log.meta as Record<string, unknown> | null;
            const apiKeyLabel =
              meta && typeof meta.apiKeyLabel === "string"
                ? meta.apiKeyLabel
                : null;
            return (
              <div key={log.id} className="px-5 py-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={levelTone(log.level)}>{log.level}</Badge>
                  <Badge tone={sourceTone(log.source)}>{log.source}</Badge>
                  <span className="font-mono text-xs text-zinc-200">
                    {log.event}
                  </span>
                  {log.toolName ? (
                    <span className="font-mono text-xs text-emerald-300">
                      {log.toolName}
                    </span>
                  ) : null}
                  {apiKeyLabel ? (
                    <Badge tone="sky">via {apiKeyLabel}</Badge>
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
                  <p
                    className="mt-1.5 text-xs leading-relaxed break-words text-zinc-400"
                    title={log.message}
                  >
                    {log.message}
                  </p>
                ) : null}
                {hasMeta ? (
                  <details className="mt-1.5 text-[11px]">
                    <summary className="cursor-pointer text-zinc-600 hover:text-zinc-400">
                      metadata
                    </summary>
                    <pre className="mt-1.5 overflow-x-auto rounded-md border border-zinc-800 bg-zinc-950 p-2 font-mono text-[11px] text-zinc-400">
                      {JSON.stringify(log.meta, null, 2)}
                    </pre>
                  </details>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <p className="mt-4 text-xs text-zinc-600">
        Logs are stored in your local database (data/mcport.db). No log data is
        sent anywhere.
      </p>
    </div>
  );
}
