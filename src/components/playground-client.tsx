"use client";

import clsx from "clsx";
import {
  FlaskConical,
  Loader2,
  Play,
  RefreshCw,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Badge,
  EmptyState,
  PageHeader,
  btn,
  surfaceClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/client";
import { buildExampleArgs } from "@/lib/schema-example";
import type { PlaygroundTool, ToolCallResult } from "@/lib/types";

function exampleText(tool: PlaygroundTool | null): string {
  return JSON.stringify(buildExampleArgs(tool?.inputSchema), null, 2);
}

export function PlaygroundClient({
  tools,
  embedded = false,
}: {
  tools: PlaygroundTool[];
  embedded?: boolean;
}) {
  const firstTool = tools[0] ?? null;
  const [selectedId, setSelectedId] = useState<string | null>(
    firstTool?.id ?? null,
  );
  const [query, setQuery] = useState("");
  const [argsText, setArgsText] = useState(() => exampleText(firstTool));
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    value: ToolCallResult;
    elapsed: number;
  } | null>(null);

  const selected = tools.find((tool) => tool.id === selectedId) ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tools;
    return tools.filter((tool) =>
      [tool.exposedName, tool.name, tool.serverName, tool.description ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [tools, query]);

  function selectTool(tool: PlaygroundTool) {
    setSelectedId(tool.id);
    setArgsText(exampleText(tool));
    setResult(null);
    setError(null);
  }

  function resetArgs() {
    if (!selected) return;
    setArgsText(exampleText(selected));
    setError(null);
  }

  async function runTool() {
    if (!selected) return;
    setError(null);
    setResult(null);

    const trimmed = argsText.trim();
    let parsed: unknown;
    try {
      parsed = trimmed ? JSON.parse(trimmed) : {};
    } catch {
      setError("Arguments must be valid JSON.");
      return;
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      setError("Arguments must be a JSON object.");
      return;
    }

    setRunning(true);
    try {
      const data = await apiFetch<{
        result: ToolCallResult;
        durationMs: number;
      }>("/api/playground/call", {
        method: "POST",
        body: JSON.stringify({ toolId: selected.id, arguments: parsed }),
      });
      setResult({ value: data.result, elapsed: data.durationMs });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Tool call failed");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div>
      {embedded ? null : (
        <PageHeader
          title="Playground"
          description="Call any discovered tool with JSON arguments and inspect the raw result. Calls are logged with source playground."
        />
      )}

      {tools.length === 0 ? (
        <EmptyState
          title="No tools to test yet"
          description="Add a server and run discovery first, then come back here to call its tools interactively."
          action={
            <Link href="/servers" className={btn.primary}>
              Go to servers
            </Link>
          }
        />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[310px_1fr]">
          <div className={`${surfaceClass} overflow-hidden`}>
            <div className="border-b border-zinc-800/80 p-3">
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                  Tools
                </span>
                <span className="text-[11px] text-zinc-500">
                  {tools.length}
                </span>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-zinc-500" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Filter by name or server"
                  aria-label="Filter tools"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-2 pr-3 pl-8 text-xs text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-emerald-500/60"
                />
              </div>
            </div>
            <div className="max-h-[65vh] space-y-1 overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <p className="px-2 py-6 text-center text-xs text-zinc-500">
                  No tools match that filter.
                </p>
              ) : (
                filtered.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => selectTool(tool)}
                    className={clsx(
                      "w-full rounded-lg border px-3 py-2.5 text-left transition",
                      selectedId === tool.id
                        ? "border-emerald-500/50 bg-emerald-500/5"
                        : "border-transparent hover:border-zinc-700 hover:bg-zinc-900",
                    )}
                  >
                    <span className="block font-mono text-xs break-all text-zinc-200">
                      {tool.exposedName}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-zinc-500">
                      <span>{tool.serverName}</span>
                      {!tool.enabled ? (
                        <span className="text-amber-400">· disabled</span>
                      ) : null}
                      {!tool.serverEnabled ? (
                        <span className="text-amber-400">· server off</span>
                      ) : null}
                      {tool.changed ? (
                        <span className="text-amber-400">· changed</span>
                      ) : null}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          {selected ? (
            <div className={`${surfaceClass} p-5`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <code className="break-all font-mono text-sm text-emerald-300">
                    {selected.exposedName}
                  </code>
                  <p className="mt-1 text-xs text-zinc-500">
                    Upstream tool{" "}
                    <span className="font-mono text-zinc-400">
                      {selected.name}
                    </span>{" "}
                    on {selected.serverName}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {selected.enabled ? (
                    <Badge tone="emerald">enabled</Badge>
                  ) : (
                    <Badge tone="zinc">disabled</Badge>
                  )}
                  {!selected.serverEnabled ? (
                    <Badge tone="amber">server disabled</Badge>
                  ) : null}
                  {selected.changed ? (
                    <Badge tone="amber">changed</Badge>
                  ) : null}
                </div>
              </div>

              {!selected.enabled || !selected.serverEnabled ? (
                <p className="mt-3 rounded-lg border border-amber-800/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                  This tool is not exposed on the gateway right now. The
                  playground can still call it directly for testing — enable
                  the server and tool to expose it to clients.
                </p>
              ) : null}

              <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                {selected.description ?? (
                  <span className="text-zinc-600 italic">
                    No description provided by the server.
                  </span>
                )}
              </p>

              <details className="mt-3 text-xs">
                <summary className="cursor-pointer text-zinc-500 hover:text-zinc-300">
                  Input schema
                </summary>
                <pre className="mt-2 max-h-72 overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
                  {JSON.stringify(selected.inputSchema, null, 2)}
                </pre>
              </details>

              <div className="mt-5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="playground-args"
                    className="text-xs font-medium uppercase tracking-wide text-zinc-400"
                  >
                    Arguments (JSON)
                  </label>
                  <button
                    type="button"
                    onClick={resetArgs}
                    disabled={running}
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Reset example
                  </button>
                </div>
                <textarea
                  id="playground-args"
                  rows={10}
                  value={argsText}
                  onChange={(event) => setArgsText(event.target.value)}
                  spellCheck={false}
                  className="mt-2 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs leading-relaxed text-zinc-200 outline-none focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/20"
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  Prefilled from the input schema when you pick a tool. Edit the
                  JSON before running.
                </p>
              </div>

              {error ? (
                <div className="mt-4 rounded-lg border border-red-900/70 bg-red-950/40 px-3 py-2 text-sm text-red-200">
                  {error}
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={runTool}
                  disabled={running}
                  className={btn.primary}
                >
                  {running ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                  {running ? "Running…" : "Run tool"}
                </button>
                <span className="text-xs text-zinc-500">
                  Calls {selected.serverName} directly through the gateway&apos;s
                  upstream client.
                </span>
              </div>

              {result ? (
                <div className="mt-6 border-t border-zinc-800 pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-zinc-100">
                      <FlaskConical className="h-4 w-4 text-zinc-500" />
                      Result
                    </h3>
                    {result.value.isError ? (
                      <Badge tone="red">tool error</Badge>
                    ) : (
                      <Badge tone="emerald">success</Badge>
                    )}
                    <span className="font-mono text-[11px] text-zinc-500">
                      {result.elapsed}ms
                    </span>
                  </div>
                  <pre className="mt-3 max-h-[28rem] overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap text-zinc-300">
                    {JSON.stringify(result.value, null, 2)}
                  </pre>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
