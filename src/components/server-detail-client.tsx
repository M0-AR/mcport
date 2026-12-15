"use client";

import {
  AlertTriangle,
  Check,
  Loader2,
  Pencil,
  RefreshCw,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ServerForm } from "@/components/server-form";
import {
  Badge,
  EmptyState,
  Notice,
  btn,
  surfaceClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/client";
import { formatDateTime, relativeTime, truncateText } from "@/lib/format";
import type {
  DiscoveryResult,
  SerializedServer,
  SerializedTool,
} from "@/lib/types";

function SchemaBlock({ tool }: { tool: SerializedTool }) {
  return (
    <details className="mt-3 text-xs">
      <summary className="cursor-pointer select-none text-zinc-500 hover:text-zinc-300">
        Input schema
      </summary>
      <pre className="mt-2 max-h-72 overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
        {JSON.stringify(tool.inputSchema, null, 2)}
      </pre>
    </details>
  );
}

function SecretKeys({ keys }: { keys: string[] }) {
  if (keys.length === 0) {
    return <span className="text-zinc-500">None saved</span>;
  }
  return (
    <span className="flex flex-wrap gap-1.5">
      {keys.map((key) => (
        <span
          key={key}
          className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-[11px] text-zinc-300"
        >
          {key}
        </span>
      ))}
    </span>
  );
}

export function ServerDetailClient({
  server,
  tools,
}: {
  server: SerializedServer;
  tools: SerializedTool[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [toolBusy, setToolBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: "emerald" | "amber";
    text: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const enabledTools = tools.filter((tool) => tool.enabled).length;

  async function discover() {
    setBusy("discover");
    setError(null);
    setNotice(null);
    try {
      const data = await apiFetch<{ discovery: DiscoveryResult }>(
        `/api/servers/${server.id}/discover`,
        { method: "POST" },
      );
      if (data.discovery.ok) {
        setNotice({
          tone: "emerald",
          text: `Discovered ${data.discovery.tools} tools (${data.discovery.added} new, ${data.discovery.changed} changed, ${data.discovery.removed} removed).`,
        });
      } else {
        setNotice({
          tone: "amber",
          text: `Discovery failed: ${data.discovery.error ?? "unknown error"}`,
        });
      }
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Discovery failed");
    } finally {
      setBusy(null);
    }
  }

  async function toggleServer() {
    setBusy("toggle");
    setError(null);
    try {
      await apiFetch(`/api/servers/${server.id}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: !server.enabled }),
      });
      setNotice({
        tone: "emerald",
        text: server.enabled
          ? "Server disabled. Its tools are hidden from the gateway."
          : "Server enabled. Enabled tools are live on the gateway.",
      });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Update failed");
    } finally {
      setBusy(null);
    }
  }

  async function removeServer() {
    const confirmed = window.confirm(
      `Delete "${server.name}" and its cached tools? Stored credentials for this server will be removed.`,
    );
    if (!confirmed) return;
    setBusy("delete");
    setError(null);
    try {
      await apiFetch(`/api/servers/${server.id}`, { method: "DELETE" });
      router.push("/servers");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Delete failed");
      setBusy(null);
    }
  }

  async function toggleTool(tool: SerializedTool) {
    setToolBusy(tool.id);
    setError(null);
    try {
      await apiFetch(`/api/tools/${tool.id}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: !tool.enabled }),
      });
      setNotice({
        tone: "emerald",
        text: `${server.slug}__${tool.name} ${tool.enabled ? "disabled" : "enabled"}.`,
      });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Update failed");
    } finally {
      setToolBusy(null);
    }
  }

  async function acknowledgeTool(tool: SerializedTool) {
    setToolBusy(tool.id);
    setError(null);
    try {
      await apiFetch(`/api/tools/${tool.id}`, {
        method: "PATCH",
        body: JSON.stringify({ acknowledged: true }),
      });
      setNotice({
        tone: "emerald",
        text: `Acknowledged change for ${server.slug}__${tool.name}.`,
      });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Update failed");
    } finally {
      setToolBusy(null);
    }
  }

  return (
    <div>
      <Link
        href="/servers"
        className="mb-4 inline-flex text-xs font-medium text-zinc-500 hover:text-zinc-200"
      >
        ← All servers
      </Link>

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-semibold tracking-tight text-zinc-50">
            {server.name}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone={server.transport === "http" ? "sky" : "zinc"}>
              {server.transport}
            </Badge>
            {server.enabled ? (
              <Badge tone="emerald">enabled</Badge>
            ) : (
              <Badge tone="amber">disabled</Badge>
            )}
            <span className="text-xs text-zinc-500">
              {enabledTools} / {tools.length} tools enabled
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={discover}
            disabled={busy !== null}
            className={btn.primary}
          >
            {busy === "discover" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Discover tools
          </button>
          <button
            type="button"
            onClick={() => setEditing((open) => !open)}
            className={btn.secondary}
          >
            <Pencil className="h-4 w-4" />
            {editing ? "Close editor" : "Edit"}
          </button>
          <button
            type="button"
            onClick={toggleServer}
            disabled={busy !== null}
            className={btn.secondary}
          >
            {busy === "toggle" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : null}
            {server.enabled ? "Disable" : "Enable"}
          </button>
          <button
            type="button"
            onClick={removeServer}
            disabled={busy !== null}
            className={btn.danger}
          >
            {busy === "delete" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
            Delete
          </button>
        </div>
      </div>

      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      {error ? <Notice tone="red">{error}</Notice> : null}

      {editing ? (
        <div className="mb-6">
          <ServerForm
            server={server}
            onCancel={() => setEditing(false)}
            onSaved={() => {
              setEditing(false);
              setNotice({
                tone: "emerald",
                text: "Server configuration saved. Run Discover tools to refresh the tool cache.",
              });
            }}
          />
        </div>
      ) : null}

      <div className={`${surfaceClass} p-5`}>
        <h2 className="mb-4 text-sm font-semibold text-zinc-100">
          Configuration
        </h2>
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
              Tool prefix
            </dt>
            <dd className="mt-1 font-mono text-sm text-emerald-300">
              {server.slug}__
            </dd>
            <dd className="mt-1 text-xs text-zinc-500">
              Tools appear on the gateway as{" "}
              <span className="font-mono text-zinc-400">
                {server.slug}__&lt;tool&gt;
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
              Last discovery
            </dt>
            <dd className="mt-1 text-sm text-zinc-200">
              {server.lastDiscoveredAt
                ? relativeTime(server.lastDiscoveredAt)
                : "Never"}
            </dd>
            <dd className="mt-1 text-xs text-zinc-500">
              Updated {relativeTime(server.updatedAt)} · Created{" "}
              {formatDateTime(server.createdAt)}
            </dd>
          </div>

          {server.transport === "stdio" ? (
            <>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                  Command
                </dt>
                <dd className="mt-1 break-all rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-300">
                  {[server.command, ...server.args]
                    .filter(Boolean)
                    .join(" ") || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                  Environment variables
                </dt>
                <dd className="mt-1.5 text-sm">
                  <SecretKeys keys={server.envKeys} />
                </dd>
              </div>
            </>
          ) : (
            <>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                  URL
                </dt>
                <dd className="mt-1 break-all rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-300">
                  {server.url ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                  Headers
                </dt>
                <dd className="mt-1.5 text-sm">
                  <SecretKeys keys={server.headerKeys} />
                </dd>
              </div>
            </>
          )}
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
              Secret values
            </dt>
            <dd className="mt-1.5 text-xs leading-relaxed text-zinc-500">
              Encrypted at rest with AES-256-GCM. Values are never returned by
              the API — only key names are shown here.
            </dd>
          </div>
        </dl>

        {server.lastError ? (
          <div className="mt-5 rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2.5 text-xs text-red-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>
                <p className="font-medium">Last error</p>
                <p className="mt-1 break-words" title={server.lastError}>
                  {truncateText(server.lastError, 600)}
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {!server.enabled ? (
        <div className="mt-6">
          <Notice tone="amber">
            This server is disabled. None of its tools are exposed on the
            gateway until you enable it.
          </Notice>
        </div>
      ) : null}

      <div className="mt-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              Tools{" "}
              <span className="text-sm font-normal text-zinc-500">
                ({tools.length})
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Tool names are exposed as{" "}
              <span className="font-mono text-zinc-400">
                {server.slug}__&lt;name&gt;
              </span>
              . Schema or description changes are flagged until acknowledged.
            </p>
          </div>
        </div>

        {tools.length === 0 ? (
          <EmptyState
            title="No tools discovered yet"
            description="Run discovery to start the server and cache its tool list. If the server is unreachable, the error will appear on this page."
            action={
              <button
                type="button"
                onClick={discover}
                disabled={busy !== null}
                className={btn.primary}
              >
                {busy === "discover" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Discover tools
              </button>
            }
          />
        ) : (
          <div className={`${surfaceClass} divide-y divide-zinc-800/70`}>
            {tools.map((tool) => {
              const busyTool = toolBusy === tool.id;
              return (
                <div key={tool.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <code className="break-all font-mono text-sm text-emerald-300">
                          {server.slug}__{tool.name}
                        </code>
                        {tool.enabled ? (
                          <Badge tone="emerald">enabled</Badge>
                        ) : (
                          <Badge tone="zinc">disabled</Badge>
                        )}
                        {tool.changed ? (
                          <Badge tone="amber">changed</Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-zinc-600">
                        upstream name: {tool.name}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {tool.changed ? (
                        <button
                          type="button"
                          onClick={() => acknowledgeTool(tool)}
                          disabled={busyTool}
                          className={btn.secondary}
                        >
                          {busyTool ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Check className="h-4 w-4" />
                          )}
                          Acknowledge
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => toggleTool(tool)}
                        disabled={busyTool}
                        className={btn.secondary}
                      >
                        {busyTool ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : null}
                        {tool.enabled ? "Disable" : "Enable"}
                      </button>
                    </div>
                  </div>

                  {tool.changed ? (
                    <div className="mt-3 rounded-lg border border-amber-800/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                      This tool&apos;s schema or description changed since it
                      was last reviewed. Check the input schema below and
                      acknowledge once you are happy with it.
                    </div>
                  ) : null}

                  <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
                    {tool.description ?? (
                      <span className="text-zinc-600 italic">
                        No description provided by the server.
                      </span>
                    )}
                  </p>

                  <SchemaBlock tool={tool} />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
