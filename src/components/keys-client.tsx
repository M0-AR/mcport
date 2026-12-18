"use client";

import {
  Check,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  RotateCw,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CopyButton } from "@/components/copy-button";
import {
  Badge,
  CodeBlock,
  EmptyState,
  Notice,
  PageHeader,
  btn,
  inputClass,
  labelClass,
  surfaceClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/client";
import { relativeTime } from "@/lib/format";
import { buildSnippets, gatewayUrl } from "@/lib/snippets";
import type { SerializedApiKey } from "@/lib/types";

export function KeysClient({
  keys,
  appUrl,
  hubId,
  hubName,
  hubs,
  canManage,
}: {
  keys: SerializedApiKey[];
  appUrl: string;
  hubId: string;
  hubName: string;
  hubs: Array<{ id: string; name: string }>;
  canManage: boolean;
}) {
  const router = useRouter();
  const [showCreate, setShowCreate] = useState(false);
  const [label, setLabel] = useState("");
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<{
    key: SerializedApiKey;
    secret: string;
    rotated?: boolean;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [edit, setEdit] = useState<{
    id: string;
    label: string;
    hubId: string;
  } | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const endpoint = gatewayUrl(appUrl);
  const activeCount = keys.filter((key) => !key.revokedAt).length;

  async function createKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setCreating(true);
    try {
      const result = await apiFetch<{ key: SerializedApiKey; secret: string }>(
        "/api/keys",
        {
          method: "POST",
          body: JSON.stringify({ label: label.trim() }),
        },
      );
      setCreated(result);
      setLabel("");
      setShowCreate(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create key");
    } finally {
      setCreating(false);
    }
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!edit) return;
    const value = edit.label.trim();
    if (!value) {
      setEditError("Key name is required");
      return;
    }
    setBusyId(edit.id);
    setEditError(null);
    setError(null);
    setNotice(null);
    try {
      await apiFetch<{ key: SerializedApiKey }>(`/api/keys/${edit.id}`, {
        method: "PATCH",
        body: JSON.stringify(
          canManage
            ? { label: value, hubId: edit.hubId }
            : { label: value },
        ),
      });
      const target = hubs.find((item) => item.id === edit.hubId);
      setNotice(
        canManage && edit.hubId !== hubId
          ? `Moved "${value}" to ${target?.name ?? "the selected hub"}.`
          : `Renamed key to "${value}".`,
      );
      setEdit(null);
      router.refresh();
    } catch (caught) {
      setEditError(
        caught instanceof Error ? caught.message : "Could not update key",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function rotateKey(key: SerializedApiKey) {
    const confirmed = window.confirm(
      `Rotate API key "${key.label}"? The current secret stops working immediately.`,
    );
    if (!confirmed) return;
    setBusyId(key.id);
    setError(null);
    setNotice(null);
    try {
      const result = await apiFetch<{
        key: SerializedApiKey;
        secret: string;
      }>(`/api/keys/${key.id}`, {
        method: "PATCH",
        body: JSON.stringify({ rotate: true }),
      });
      setCreated({ ...result, rotated: true });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not rotate key");
    } finally {
      setBusyId(null);
    }
  }

  async function revokeKey(key: SerializedApiKey) {
    const confirmed = window.confirm(
      `Revoke API key "${key.label}"? Any client using it will get 401 responses immediately.`,
    );
    if (!confirmed) return;
    setBusyId(key.id);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/keys/${key.id}`, { method: "DELETE" });
      setNotice(`Revoked "${key.label}".`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not revoke key");
    } finally {
      setBusyId(null);
    }
  }

  const secretSnippets = created
    ? buildSnippets(appUrl, created.secret).filter(
        (snippet) => snippet.id === "claude-code",
      )
    : [];

  return (
    <div>
      <PageHeader
        title="API Keys"
        description="Clients authenticate to your gateway with a bearer key. Each key belongs to a hub and can be moved via Edit. Keys are stored as SHA-256 hashes and can be revoked instantly."
        actions={
          <button
            type="button"
            onClick={() => {
              setError(null);
              setNotice(null);
              setShowCreate(true);
            }}
            className={btn.primary}
          >
            <Plus className="h-4 w-4" />
            Create Key
          </button>
        }
      />

      {notice ? <Notice>{notice}</Notice> : null}
      {error && !showCreate ? <Notice tone="red">{error}</Notice> : null}

      <div className={`${surfaceClass} mb-6 p-5`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
              Gateway endpoint
            </p>
            <code className="mt-1 block break-all font-mono text-sm text-emerald-300">
              {endpoint}
            </code>
            <p className="mt-1 text-xs text-zinc-500">
              Streamable HTTP MCP endpoint. Send{" "}
              <span className="font-mono text-zinc-400">
                Authorization: Bearer &lt;key&gt;
              </span>
              . {activeCount} active {activeCount === 1 ? "key" : "keys"} in{" "}
              {hubName}.
            </p>
          </div>
          <CopyButton
            text={endpoint}
            label="Copy URL"
            className={`${btn.secondary} shrink-0`}
          />
        </div>
      </div>

      {keys.length === 0 ? (
        <EmptyState
          title="No API keys yet"
          description="Create a key, copy the secret while it is shown, and paste it into your MCP client config."
          action={
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className={btn.primary}
            >
              <Plus className="h-4 w-4" />
              Create Key
            </button>
          }
        />
      ) : (
        <div className={`${surfaceClass} divide-y divide-zinc-800/70`}>
          {keys.map((key) => {
            const revoked = Boolean(key.revokedAt);
            const busy = busyId === key.id;
            return (
              <div
                key={key.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <KeyRound className="h-4 w-4 text-zinc-500" />
                    <span className="text-sm font-medium text-zinc-100">
                      {key.label}
                    </span>
                    <Badge tone="zinc">{hubName}</Badge>
                    {revoked ? (
                      <Badge tone="red">revoked</Badge>
                    ) : (
                      <Badge tone="emerald">active</Badge>
                    )}
                  </div>
                  <p className="mt-1.5 font-mono text-xs text-zinc-400">
                    {key.prefix}…{key.last4}
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Created {relativeTime(key.createdAt)} · Last used{" "}
                    {key.lastUsedAt ? relativeTime(key.lastUsedAt) : "never"}
                    {key.revokedAt
                      ? ` · Revoked ${relativeTime(key.revokedAt)}`
                      : ""}
                  </p>

                </div>
                {!revoked ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEdit({
                          id: key.id,
                          label: key.label,
                          hubId,
                        });
                        setEditError(null);
                        setError(null);
                      }}
                      disabled={busy}
                      className={btn.secondary}
                    >
                      <Pencil className="h-4 w-4" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => rotateKey(key)}
                      disabled={busy}
                      className={btn.secondary}
                    >
                      {busy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <RotateCw className="h-4 w-4" />
                      )}
                      Rotate
                    </button>
                    <button
                      type="button"
                      onClick={() => revokeKey(key)}
                      disabled={busy}
                      className={btn.danger}
                    >
                      <Trash2 className="h-4 w-4" />
                      Revoke
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {showCreate ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-key-title"
            className={`${surfaceClass} w-full max-w-md p-5`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="create-key-title"
                  className="text-base font-semibold text-zinc-100"
                >
                  Create API Key
                </h2>
                <p className="mt-1 text-xs text-zinc-500">
                  Give the key a name so you can recognize the client using it.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCreate(false);
                  setLabel("");
                  setError(null);
                }}
                aria-label="Close"
                className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {error ? (
              <div className="mt-4">
                <Notice tone="red">{error}</Notice>
              </div>
            ) : null}
            <form onSubmit={createKey} className="mt-4">
              <label htmlFor="key-label" className={labelClass}>
                API Key Name
              </label>
              <input
                id="key-label"
                type="text"
                required
                autoFocus
                maxLength={80}
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder="laptop / claude-code / ci"
                className={inputClass}
              />
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreate(false);
                    setLabel("");
                    setError(null);
                  }}
                  className={btn.secondary}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className={btn.primary}
                >
                  {creating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <KeyRound className="h-4 w-4" />
                  )}
                  Create Key
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {edit ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-key-title"
            className={`${surfaceClass} w-full max-w-md p-5`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="edit-key-title"
                  className="text-base font-semibold text-zinc-100"
                >
                  Edit API Key
                </h2>
                <p className="mt-1 text-xs text-zinc-500">
                  {canManage
                    ? "Rename the key or move it to another hub."
                    : "Rename the key."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEdit(null);
                  setEditError(null);
                }}
                aria-label="Close"
                className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {editError ? (
              <div className="mt-4">
                <Notice tone="red">{editError}</Notice>
              </div>
            ) : null}
            <form onSubmit={saveEdit} className="mt-4">
              <label htmlFor="edit-key-label" className={labelClass}>
                API Key Name
              </label>
              <input
                id="edit-key-label"
                type="text"
                required
                autoFocus
                maxLength={80}
                value={edit.label}
                onChange={(event) =>
                  setEdit({ ...edit, label: event.target.value })
                }
                className={inputClass}
              />
              {canManage ? (
                <>
                  <label htmlFor="edit-key-hub" className={`${labelClass} mt-4`}>
                    Hub
                  </label>
                  <select
                    id="edit-key-hub"
                    value={edit.hubId}
                    onChange={(event) =>
                      setEdit({ ...edit, hubId: event.target.value })
                    }
                    className={inputClass}
                  >
                    {hubs.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Moving a key changes which hub&apos;s servers and tools it
                    can access. Only hub owners and admins can move keys.
                  </p>
                </>
              ) : null}
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEdit(null);
                    setEditError(null);
                  }}
                  className={btn.secondary}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === edit.id}
                  className={btn.primary}
                >
                  {busyId === edit.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {created ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="key-created-title"
            className={`${surfaceClass} max-h-[90vh] w-full max-w-lg overflow-y-auto p-5`}
          >
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-700/60 bg-emerald-950/40 text-emerald-300">
                <Check className="h-4 w-4" />
              </span>
              <div>
                <h2
                  id="key-created-title"
                  className="text-base font-semibold text-zinc-100"
                >
                  {created.rotated
                    ? "API Key Rotated"
                    : "API Key Created Successfully"}
                </h2>
                <p className="mt-1 text-xs text-zinc-500">
                  {created.rotated
                    ? "The previous secret stopped working. Copy the new secret now."
                    : "Copy and save this key now. It will not be shown again."}{" "}
                  Label: {created.key.label}.
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-lg border border-zinc-800 bg-zinc-950 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
                  API Key
                </span>
                <CopyButton text={created.secret} label="Copy Key" />
              </div>
              <code className="mt-2 block break-all font-mono text-sm text-emerald-300">
                {created.secret}
              </code>
            </div>

            {secretSnippets.map((snippet) => (
              <div key={snippet.id} className="mt-4">
                <p className="mb-2 text-xs text-zinc-500">
                  Connect Claude Code right away:
                </p>
                <CodeBlock code={snippet.code} label={snippet.language} />
              </div>
            ))}

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setCreated(null);
                  setNotice(
                    created.rotated ? "Key rotated." : "API key created.",
                  );
                }}
                className={btn.primary}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
