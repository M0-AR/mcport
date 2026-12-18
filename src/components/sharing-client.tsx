"use client";

import { Copy, Link2, Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Badge,
  EmptyState,
  Notice,
  PageHeader,
  btn,
  inputClass,
  labelClass,
  surfaceClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/client";
import { formatDateTime } from "@/lib/format";
import type { ShareView } from "@/lib/shares";

export function SharingClient({
  hubName,
  canManage,
  shares,
  servers,
}: {
  hubName: string;
  canManage: boolean;
  shares: ShareView[];
  servers: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [scope, setScope] = useState("hub");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    setNotice(null);
    setCreatedUrl(null);
    try {
      const data = await apiFetch<{ sharePath: string }>("/api/shares", {
        method: "POST",
        body: JSON.stringify(
          scope === "hub" ? {} : { serverId: scope },
        ),
      });
      const url = `${window.location.origin}${data.sharePath}`;
      setCreatedUrl(url);
      setNotice("Read-only link created. Anyone with it can view this resource.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create link");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!createdUrl) return;
    try {
      await navigator.clipboard.writeText(createdUrl);
      setNotice("Link copied.");
    } catch {
      setError("Could not copy the link");
    }
  }

  async function revoke(share: ShareView) {
    if (!window.confirm(`Revoke "${share.label}"? The link will stop working.`)) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/shares?id=${encodeURIComponent(share.id)}`, {
        method: "DELETE",
      });
      setNotice("Share link revoked.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not revoke link");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Sharing"
        description="Create read-only public links to a server or the whole hub. Credentials, environment variables, and headers are never included."
      />

      {notice ? <Notice>{notice}</Notice> : null}
      {error ? <Notice tone="red">{error}</Notice> : null}

      {createdUrl ? (
        <div className={`${surfaceClass} mb-5 p-4`}>
          <p className="text-xs text-zinc-400">New share link</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1.5 font-mono text-xs text-zinc-300">
              {createdUrl}
            </code>
            <button type="button" onClick={copy} className={btn.secondary}>
              <Copy className="h-3.5 w-3.5" />
              Copy
            </button>
          </div>
          <p className="mt-2 text-[11px] text-zinc-500">
            This link is shown once. You can revoke it below at any time.
          </p>
        </div>
      ) : null}

      {canManage ? (
        <div className={`${surfaceClass} mb-6 p-5`}>
          <h2 className="mb-4 text-sm font-semibold text-zinc-100">
            Create a read-only link
          </h2>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label htmlFor="share-scope" className={labelClass}>
                Scope
              </label>
              <select
                id="share-scope"
                value={scope}
                onChange={(event) => setScope(event.target.value)}
                className={inputClass}
              >
                <option value="hub">{hubName} — whole hub</option>
                {servers.map((server) => (
                  <option key={server.id} value={server.id}>
                    {server.name} — single server
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={create}
              disabled={busy}
              className={`${btn.primary} shrink-0`}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Link2 className="h-4 w-4" />
              )}
              Create link
            </button>
          </div>
        </div>
      ) : null}

      {!canManage ? (
        <Notice>
          Only hub owners and admins can create or manage share links.
        </Notice>
      ) : null}

      {canManage && shares.length === 0 ? (
        <EmptyState
          title="No share links yet"
          description="Owners and admins can publish a read-only view of a hub or a single server."
        />
      ) : null}

      {canManage && shares.length > 0 ? (
        <div className={`${surfaceClass} divide-y divide-zinc-800/70`}>
          {shares.map((share) => (
            <div
              key={share.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-medium text-zinc-100">
                    {share.label}
                  </p>
                  <Badge tone={share.serverId ? "sky" : "emerald"}>
                    {share.scope}
                  </Badge>
                  {share.revokedAt ? <Badge tone="red">revoked</Badge> : null}
                </div>
                <p className="mt-1 text-[11px] text-zinc-500">
                  Created {formatDateTime(share.createdAt)}
                  {share.serverName ? ` · ${share.serverName}` : ""}
                </p>
              </div>
              {canManage && !share.revokedAt ? (
                <button
                  type="button"
                  onClick={() => revoke(share)}
                  disabled={busy}
                  className={btn.danger}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Revoke
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
