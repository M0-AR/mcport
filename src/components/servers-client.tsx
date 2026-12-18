"use client";

import {
  Cable,
  Download,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Server as ServerIcon,
  Share2,
  ShieldCheck,
  Trash2,
  Unplug,
  Upload,
  Wand2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent } from "react";
import {
  Badge,
  EmptyState,
  Notice,
  PageHeader,
  btn,
  inputClass,
  surfaceClass,
} from "@/components/ui";
import { ServerForm } from "@/components/server-form";
import { SmartAdd } from "@/components/smart-add";
import { apiFetch } from "@/lib/client";
import { formatDateTime, relativeTime, truncateText } from "@/lib/format";
import type { DiscoveryResult, SerializedServer } from "@/lib/types";

function targetSummary(server: SerializedServer): string {
  if (server.transport === "http") return server.url ?? "";
  return [server.command, ...server.args].filter(Boolean).join(" ");
}

export function ServersClient({
  servers,
  canManage,
}: {
  servers: SerializedServer[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [showSmart, setShowSmart] = useState(false);
  const [editing, setEditing] = useState<SerializedServer | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<{
    tone: "emerald" | "amber";
    text: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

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

  async function authenticate(server: SerializedServer) {
    setBusyId(server.id);
    setError(null);
    try {
      const data = await apiFetch<{
        authorizationUrl?: string;
        authorized?: boolean;
      }>(`/api/servers/${server.id}/oauth/start`, { method: "POST" });
      if (data.authorized) {
        setNotice({
          tone: "emerald",
          text: `OAuth connected for ${server.name}.`,
        });
        router.refresh();
        return;
      }
      if (!data.authorizationUrl) {
        throw new Error("The authorization URL was not returned");
      }
      const popup = window.open(
        data.authorizationUrl,
        "mcport-oauth",
        "width=560,height=760",
      );
      setNotice(
        popup
          ? {
              tone: "emerald",
              text: `Finish authorizing ${server.name} in the popup, then run Discover.`,
            }
          : {
              tone: "amber",
              text: "The popup was blocked. Open the server's Configuration tab to retry.",
            },
      );
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not start OAuth",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function unlinkOAuth(server: SerializedServer) {
    const confirmed = window.confirm(
      `Unlink OAuth for ${server.name}? Stored tokens and client credentials will be removed.`,
    );
    if (!confirmed) return;
    setBusyId(server.id);
    setError(null);
    try {
      await apiFetch(`/api/servers/${server.id}`, {
        method: "PATCH",
        body: JSON.stringify({ clearOAuth: true }),
      });
      setNotice({
        tone: "emerald",
        text: `OAuth unlinked for ${server.name}.`,
      });
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not unlink OAuth",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function exportServers() {
    setExporting(true);
    setError(null);
    try {
      const response = await fetch("/api/servers/export");
      if (!response.ok) {
        let message = `Export failed (${response.status})`;
        try {
          const payload = (await response.json()) as { error?: unknown };
          if (payload.error) message = String(payload.error);
        } catch {
          message = `Export failed (${response.status})`;
        }
        throw new Error(message);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "mcport-servers.json";
      link.click();
      URL.revokeObjectURL(url);
      setNotice({ tone: "emerald", text: "Exported servers to JSON." });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Export failed");
    } finally {
      setExporting(false);
    }
  }

  async function importServers(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setImporting(true);
    setError(null);
    try {
      const payload = JSON.parse(await file.text()) as Record<string, unknown>;
      const data = await apiFetch<{
        added: number;
        failed: Array<{ name: string; error: string }>;
      }>("/api/servers/import", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setNotice({
        tone: data.failed.length ? "amber" : "emerald",
        text: data.failed.length
          ? `Imported ${data.added} ${data.added === 1 ? "server" : "servers"}. Failed: ${data.failed.map((item) => `${item.name} (${item.error})`).join("; ")}`
          : `Imported ${data.added} ${data.added === 1 ? "server" : "servers"}. Re-enter any env vars, headers, or OAuth credentials, then run Discover.`,
      });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Import failed");
    } finally {
      setImporting(false);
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

  async function share(serverId: string | null) {
    const key = serverId ?? "hub";
    setSharingId(key);
    setError(null);
    try {
      const data = await apiFetch<{ sharePath: string }>("/api/shares", {
        method: "POST",
        body: JSON.stringify(serverId ? { serverId } : {}),
      });
      const link = `${window.location.origin}${data.sharePath}`;
      await navigator.clipboard.writeText(link);
      setNotice({
        tone: "emerald",
        text: `Read-only share link copied: ${link}`,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create share");
    } finally {
      setSharingId(null);
    }
  }

  const stats = {
    total: servers.length,
    active: servers.filter((server) => server.enabled).length,
    stdio: servers.filter((server) => server.transport === "stdio").length,
    http: servers.filter((server) => server.transport === "http").length,
  };
  const term = query.trim().toLowerCase();
  const visible = term
    ? servers.filter((server) =>
        [
          server.name,
          server.slug,
          server.url ?? "",
          server.command ?? "",
          ...server.args,
        ]
          .join(" ")
          .toLowerCase()
          .includes(term),
      )
    : servers;

  return (
    <div>
      <PageHeader
        title="MCP Server Management"
        description="Configure and manage your MCP servers. Connect to external tools and services through command-line or URL-based interfaces."
        badge={<Badge tone="emerald">MCP Servers</Badge>}
        actions={
          canManage ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => share(null)}
              disabled={sharingId === "hub"}
              className={btn.secondary}
            >
              {sharingId === "hub" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Share2 className="h-4 w-4" />
              )}
              Share Hub
            </button>
            <button
              type="button"
              onClick={exportServers}
              disabled={exporting || servers.length === 0}
              className={btn.secondary}
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Export
            </button>
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              disabled={importing}
              className={btn.secondary}
            >
              {importing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              Import
            </button>
            <input
              ref={importRef}
              type="file"
              accept="application/json,.json"
              onChange={importServers}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => {
                setShowSmart((open) => !open);
                setShowForm(false);
              }}
              className={btn.secondary}
            >
              <Wand2 className="h-4 w-4" />
              Smart Add
            </button>
            <button
              type="button"
              onClick={() => {
                setShowForm((open) => !open);
                setShowSmart(false);
              }}
              className={btn.primary}
            >
              <Plus className="h-4 w-4" />
              Add server
            </button>
          </div>
          ) : undefined
        }
      />

      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      {error ? <Notice tone="red">{error}</Notice> : null}

      {showSmart ? (
        <SmartAdd
          onCancel={() => setShowSmart(false)}
          onAdded={({ added, failed }) => {
            setShowSmart(false);
            setNotice({
              tone: failed.length ? "amber" : "emerald",
              text:
                failed.length > 0
                  ? `Added ${added} of ${added + failed.length} servers. Failed: ${failed.join("; ")}`
                  : `Added ${added} ${added === 1 ? "server" : "servers"}.`,
            });
            router.refresh();
          }}
        />
      ) : null}

      {showForm ? (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 p-4 sm:p-6">
          <div className="mx-auto w-full max-w-2xl">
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
        </div>
      ) : null}

      {editing ? (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 p-4 sm:p-6">
          <div className="mx-auto w-full max-w-2xl">
            <ServerForm
              server={editing}
              onCancel={() => setEditing(null)}
              onSaved={({ discovery }) => {
                setEditing(null);
                if (discovery?.ok) {
                  setNotice({
                    tone: "emerald",
                    text: `Server saved. Discovered ${discovery.tools} tools.`,
                  });
                } else if (discovery) {
                  setNotice({
                    tone: "amber",
                    text: `Server saved, but tool discovery failed: ${discovery.error ?? "unknown error"}.`,
                  });
                }
                router.refresh();
              }}
            />
          </div>
        </div>
      ) : null}

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Total Servers", value: stats.total },
          { label: "Active", value: stats.active },
          { label: "STDIO", value: stats.stdio },
          { label: "Streamable", value: stats.http },
        ].map((item) => (
          <div key={item.label} className={`${surfaceClass} px-4 py-3`}>
            <p className="text-[11px] uppercase tracking-wide text-zinc-500">
              {item.label}
            </p>
            <p className="mt-1 text-xl font-semibold text-zinc-100">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search servers"
          className={`${inputClass} pl-9`}
        />
      </div>

      {servers.length === 0 ? (
        showForm || showSmart ? null : (
          <EmptyState
            title="No Servers Found"
            description={
              canManage
                ? "You haven't added any MCP servers yet."
                : "No servers have been shared with you yet. Ask a hub owner or admin for access."
            }
            action={
              canManage ? (
                <button
                  type="button"
                  onClick={() => setShowForm(true)}
                  className={btn.primary}
                >
                  <Plus className="h-4 w-4" />
                  Add Your First Server
                </button>
              ) : undefined
            }
          />
        )
      ) : visible.length === 0 ? (
        <div className={`${surfaceClass} p-6 text-sm text-zinc-500`}>
          No servers match &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="grid items-start gap-4 md:grid-cols-2">
          {visible.map((server) => {
            const busy = busyId === server.id;
            const target = targetSummary(server);
            return (
              <div key={server.id} className={`${surfaceClass} p-5`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          server.enabled ? "bg-emerald-400" : "bg-zinc-600"
                        }`}
                      />
                      <Link
                        href={`/servers/${server.id}`}
                        className="text-base font-semibold text-zinc-100 hover:text-emerald-300"
                      >
                        {server.name}
                      </Link>
                      <Badge tone={server.transport === "http" ? "sky" : "zinc"}>
                        <Cable className="mr-1 h-3 w-3" />
                        {server.transport === "http" ? "Streamable" : "STDIO"}
                      </Badge>
                      {server.enabled ? (
                        <Badge tone="emerald">Active</Badge>
                      ) : (
                        <Badge tone="amber">Disabled</Badge>
                      )}
                      {server.transport === "http" && server.oauthConnected ? (
                        <Badge tone="emerald">Authenticated</Badge>
                      ) : null}
                      {server.transport === "http" &&
                      !server.oauthConnected &&
                      server.headerKeys.length === 0 ? (
                        <Badge tone="amber">Not Authenticated</Badge>
                      ) : null}
                      {server.changedToolCount > 0 ? (
                        <Badge tone="amber">
                          {server.changedToolCount} changed
                        </Badge>
                      ) : null}
                    </div>
                    {server.description ? (
                      <p className="mt-2 text-sm text-zinc-400">
                        {server.description}
                      </p>
                    ) : null}
                    <p
                      className="mt-2 font-mono text-xs text-zinc-500"
                      title={target}
                    >
                      {truncateText(target, 110)}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2 text-right text-xs text-zinc-500">
                    {canManage ? (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={server.enabled}
                      aria-label={
                        server.enabled
                          ? `Disable ${server.name}`
                          : `Enable ${server.name}`
                      }
                      onClick={() => toggleEnabled(server)}
                      disabled={busy}
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${
                        server.enabled ? "bg-emerald-500" : "bg-zinc-700"
                      } disabled:cursor-not-allowed disabled:opacity-50`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                          server.enabled
                            ? "translate-x-[18px]"
                            : "translate-x-0.5"
                        }`}
                      />
                    </button>
                    ) : null}
                    <p>
                      {server.enabledToolCount} / {server.toolCount} tools
                      enabled
                    </p>
                    <p className="flex items-center justify-end gap-1.5 text-zinc-500">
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
                  {canManage ? (
                  <>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(server);
                      setShowForm(false);
                      setShowSmart(false);
                    }}
                    disabled={busy}
                    className={btn.secondary}
                  >
                    <Pencil className="h-4 w-4" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => share(server.id)}
                    disabled={sharingId !== null}
                    className={btn.secondary}
                  >
                    {sharingId === server.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Share2 className="h-4 w-4" />
                    )}
                    Share
                  </button>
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
                  {server.transport === "http" &&
                  !server.oauthConnected &&
                  server.headerKeys.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => authenticate(server)}
                      disabled={busy}
                      className={btn.secondary}
                    >
                      <ShieldCheck className="h-4 w-4" />
                      Authenticate
                    </button>
                  ) : null}
                  {server.transport === "http" && server.oauthConnected ? (
                    <>
                      <button
                        type="button"
                        onClick={() => authenticate(server)}
                        disabled={busy}
                        className={btn.secondary}
                      >
                        <RefreshCw className="h-4 w-4" />
                        Refresh
                      </button>
                      <button
                        type="button"
                        onClick={() => unlinkOAuth(server)}
                        disabled={busy}
                        className={btn.secondary}
                      >
                        <Unplug className="h-4 w-4" />
                        Unlink
                      </button>
                    </>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => remove(server)}
                    disabled={busy}
                    className={`${btn.danger} ml-auto whitespace-nowrap`}
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </button>
                  </>
                  ) : null}
                  <span className="w-full text-[11px] text-zinc-600 sm:w-auto">
                    created {formatDateTime(server.createdAt)} · updated{" "}
                    {relativeTime(server.updatedAt)}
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
