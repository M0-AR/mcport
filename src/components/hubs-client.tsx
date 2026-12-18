"use client";

import { Boxes, Check, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  Badge,
  Notice,
  PageHeader,
  btn,
  inputClass,
  labelClass,
  surfaceClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/client";
import type { HubMemberRole } from "@/lib/db";
import { formatDateTime } from "@/lib/format";

type HubView = {
  id: string;
  name: string;
  createdAt: number;
};

export function HubsClient({
  hubs,
  activeHubId,
  roles,
}: {
  hubs: HubView[];
  activeHubId: string;
  roles: Record<string, HubMemberRole>;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [switching, setSwitching] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function renameHub(hub: HubView) {
    const next = renameValue.trim();
    if (!next || next === hub.name) {
      setRenamingId(null);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch("/api/hubs", {
        method: "PATCH",
        body: JSON.stringify({ hubId: hub.id, name: next }),
      });
      setNotice(`Renamed hub to "${next}".`);
      setRenamingId(null);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not rename hub");
    } finally {
      setBusy(false);
    }
  }

  async function deleteHub(hub: HubView) {
    const typed = window.prompt(
      `Type "${hub.name}" to permanently delete this hub and its servers, keys, and logs.`,
    );
    if (typed === null) return;
    if (typed !== hub.name) {
      setError("The hub name did not match. Nothing was deleted.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(
        `/api/hubs?hubId=${encodeURIComponent(hub.id)}&confirm=${encodeURIComponent(typed)}`,
        { method: "DELETE" },
      );
      setNotice(`Deleted hub "${hub.name}".`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete hub");
    } finally {
      setBusy(false);
    }
  }

  async function createHub(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setCreating(true);
    try {
      const result = await apiFetch<{ hub: HubView }>("/api/hubs", {
        method: "POST",
        body: JSON.stringify({ name: name.trim() }),
      });
      setNotice(`Created hub "${result.hub.name}" and made it active.`);
      setName("");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create hub");
    } finally {
      setCreating(false);
    }
  }

  async function switchToHub(hub: HubView) {
    setError(null);
    setNotice(null);
    setSwitching(hub.id);
    try {
      await apiFetch("/api/hubs", {
        method: "PUT",
        body: JSON.stringify({ hubId: hub.id }),
      });
      setNotice(`Switched to "${hub.name}".`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not switch hub");
    } finally {
      setSwitching(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Hubs"
        description="Hubs are separate workspaces. Each hub has its own servers, tools, API keys, provider keys, and logs."
      />

      {notice ? <Notice>{notice}</Notice> : null}
      {error ? <Notice tone="red">{error}</Notice> : null}

      <form onSubmit={createHub} className={`${surfaceClass} mb-6 p-5`}>
        <h2 className="mb-4 text-sm font-semibold text-zinc-100">
          Create a hub
        </h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="hub-name" className={labelClass}>
              Name
            </label>
            <input
              id="hub-name"
              type="text"
              required
              maxLength={60}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Work"
              className={inputClass}
            />
          </div>
          <button
            type="submit"
            disabled={creating}
            className={`${btn.primary} shrink-0`}
          >
            {creating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Create hub
          </button>
        </div>
      </form>

      <div className={`${surfaceClass} divide-y divide-zinc-800/70`}>
        {hubs.map((hub) => {
          const active = hub.id === activeHubId;
          const hubRole = roles[hub.id] ?? "member";
          const canRename = hubRole === "owner" || hubRole === "admin";
          const canDelete = hubRole === "owner";
          const renaming = renamingId === hub.id;
          return (
            <div
              key={hub.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-400">
                  <Boxes className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  {renaming ? (
                    <div className="flex items-center gap-2">
                      <input
                        value={renameValue}
                        onChange={(event) => setRenameValue(event.target.value)}
                        maxLength={60}
                        aria-label="New hub name"
                        className={`${inputClass} py-1`}
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => void renameHub(hub)}
                        disabled={busy}
                        className={btn.primary}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingId(null)}
                        disabled={busy}
                        className={btn.secondary}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium text-zinc-100">
                        {hub.name}
                      </span>
                      {active ? (
                        <Badge tone="emerald">
                          <Check className="h-3 w-3" />
                          active
                        </Badge>
                      ) : null}
                      {hubRole !== "owner" ? (
                        <Badge tone="zinc">{hubRole}</Badge>
                      ) : null}
                    </div>
                  )}
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Created {formatDateTime(hub.createdAt)}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canRename && !renaming ? (
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingId(hub.id);
                      setRenameValue(hub.name);
                    }}
                    disabled={busy}
                    className={btn.secondary}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Rename
                  </button>
                ) : null}
                {canDelete ? (
                  <button
                    type="button"
                    onClick={() => void deleteHub(hub)}
                    disabled={busy}
                    className={btn.danger}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                ) : null}
                {active ? (
                  <span className="text-xs text-zinc-500">In use</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => switchToHub(hub)}
                    disabled={switching !== null}
                    className={btn.secondary}
                  >
                    {switching === hub.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : null}
                    Switch to hub
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
