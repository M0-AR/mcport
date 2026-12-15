"use client";

import {
  Loader2,
  Plus,
  RefreshCw,
  Server as ServerIcon,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Badge,
  EmptyState,
  Notice,
  PageHeader,
  btn,
  surfaceClass,
} from "@/components/ui";
import { ServerForm } from "@/components/server-form";
import { apiFetch } from "@/lib/client";
import { relativeTime, truncateText } from "@/lib/format";
import type { DiscoveryResult, SerializedServer } from "@/lib/types";

function targetSummary(server: SerializedServer): string {
  if (server.transport === "http") return server.url ?? "";
  return [server.command, ...server.args].filter(Boolean).join(" ");
}

export function ServersClient({ servers }: { servers: SerializedServer[] }) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [notice, setNotice] = useState<{
    tone: "emerald" | "amber";
    text: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function discover(server: SerializedServer) {
    setBusyId(server.id);
    setError(null);
    try {
      const data = await apiFetch<{ discovery: DiscoveryResult }>(
        `/api/servers/${server.id}/discover`,
        { method: "POST" },
      );
      if (data.discovery.ok) {
        setNotice({
          tone: "emerald",
          text: `Discovered ${data.discovery.tools} tools on ${server.name} (${data.discovery.added} new, ${data.discovery.changed} changed, ${data.discovery.removed} removed).`,
        });
      } else {
        setNotice({
          tone: "amber",
          text: `Discovery failed for ${server.name}: ${data.discovery.error ?? "unknown error"}`,
        });
      }
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Discovery failed");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleEnabled(server: SerializedServer) {
    setBusyId(server.id);
    setError(null);
    try {
      await apiFetch(`/api/servers/${server.id}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: !server.enabled }),
      });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(server: SerializedServer) {
    const confirmed = window.confirm(
      `Delete "${server.name}" and its cached tools? Stored credentials for this server will be removed.`,
    );
    if (!confirmed) return;
    setBusyId(server.id);
    setError(null);
    try {
      await apiFetch(`/api/servers/${server.id}`, { method: "DELETE" });
      setNotice({ tone: "emerald", text: `Removed ${server.name}.` });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Delete failed");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Servers"
        description="Register stdio commands and remote HTTP endpoints, then discover the tools they expose."
        actions={
          <button
            type="button"
            onClick={() => setShowForm((open) => !open)}
            className={btn.primary}
          >
            <Plus className="h-4 w-4" />
            Add server
          </button>
        }
      />

      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      {error ? <Notice tone="red">{error}</Notice> : null}

      {showForm ? (
        <div className="mb-6">
          <ServerForm
            onCancel={() => setShowForm(false)}
            onSaved={({ discovery }) => {
              setShowForm(false);
              if (!discovery) {
                setNotice(null);
              } else if (discovery.ok) {
                setNotice({
                  tone: "emerald",
                  text: `Server added. Discovered ${discovery.tools} tools.`,
                });
              } else {
                setNotice({
                  tone: "amber",
                  text: `Server added, but tool discovery failed: ${discovery.error ?? "unknown error"}. Check the config and run discovery again.`,
                });
              }
            }}
          />
        </div>
      ) : null}

      {servers.length === 0 && !showForm ? (
        <EmptyState
          title="No servers yet"
          description="Add a stdio command such as npx or a remote HTTP MCP endpoint. MCPort will start it, list its tools, and keep the cache in sync."
          action={
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className={btn.primary}
            >
              <Plus className="h-4 w-4" />
              Add your first server
            </button>
          }
        />
      ) : (
        <div className="grid gap-4">
          {servers.map((server) => {
            const busy = busyId === server.id;
            const target = targetSummary(server);
            return (
              <div key={server.id} className={`${surfaceClass} p-5`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/servers/${server.id}`}
                        className="text-base font-semibold text-zinc-100 hover:text-emerald-300"
                      >
                        {server.name}
                      </Link>
                      <Badge tone={server.transport === "http" ? "sky" : "zinc"}>
                        {server.transport}
                      </Badge>
                      {server.enabled ? (
                        <Badge tone="emerald">enabled</Badge>
                      ) : (
                        <Badge tone="amber">disabled</Badge>
                      )}
                      {server.changedToolCount > 0 ? (
                        <Badge tone="amber">
                          {server.changedToolCount} changed
                        </Badge>
                      ) : null}
                    </div>
                    <p
                      className="mt-2 font-mono text-xs text-zinc-500"
                      title={target}
                    >
                      {truncateText(target, 110)}
                    </p>
                  </div>
                  <div className="text-right text-xs text-zinc-500">
                    <p>
                      {server.enabledToolCount} / {server.toolCount} tools
                      enabled
                    </p>
                    <p className="mt-1 flex items-center justify-end gap-1.5 text-zinc-500">
                      <ServerIcon className="h-3 w-3" />
                      prefix{" "}
                      <span className="font-mono text-zinc-400">
                        {server.slug}__
                      </span>
                    </p>
                  </div>
                </div>

                {server.lastError ? (
                  <div className="mt-3 rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-xs text-red-200">
                    <span className="font-medium">Last error:</span>{" "}
                    <span title={server.lastError}>
                      {truncateText(server.lastError, 240)}
                    </span>
                  </div>
                ) : null}

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-800/70 pt-4">
                  <Link
                    href={`/servers/${server.id}`}
                    className={btn.secondary}
                  >
                    Manage tools
                  </Link>
                  <button
                    type="button"
                    onClick={() => discover(server)}
                    disabled={busy}
                    className={btn.secondary}
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4" />
                    )}
                    Discover
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleEnabled(server)}
                    disabled={busy}
                    className={btn.secondary}
                  >
                    {server.enabled ? "Disable" : "Enable"}
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(server)}
                    disabled={busy}
                    className={`${btn.danger} ml-auto`}
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </button>
                  <span className="w-full text-[11px] text-zinc-600 sm:w-auto">
                    updated {relativeTime(server.updatedAt)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
