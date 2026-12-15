"use client";

import { KeyRound, Loader2, Plus, Trash2 } from "lucide-react";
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
}: {
  keys: SerializedApiKey[];
  appUrl: string;
}) {
  const router = useRouter();
  const [label, setLabel] = useState("");
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<{
    key: SerializedApiKey;
    secret: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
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
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create key");
    } finally {
      setCreating(false);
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
      if (created?.key.id === key.id) setCreated(null);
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
        title="API keys"
        description="Clients authenticate to your gateway with a bearer key. Keys are stored as SHA-256 hashes and can be revoked instantly."
      />

      {notice ? <Notice>{notice}</Notice> : null}
      {error ? <Notice tone="red">{error}</Notice> : null}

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
              .
            </p>
          </div>
          <CopyButton
            text={endpoint}
            label="Copy URL"
            className={`${btn.secondary} shrink-0`}
          />
        </div>
      </div>

      {created ? (
        <div className="mb-6 rounded-xl border border-emerald-700/60 bg-emerald-950/30 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-emerald-100">
                New key created — copy it now
              </h2>
              <p className="mt-1 text-xs text-emerald-200/80">
                This secret is shown only once and cannot be retrieved later.
                Label: {created.key.label}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreated(null)}
              className={btn.secondary}
            >
              Hide key
            </button>
          </div>
          <div className="mt-4 flex flex-col gap-2 rounded-lg border border-emerald-800/60 bg-zinc-950 p-3 sm:flex-row sm:items-center sm:justify-between">
            <code className="break-all font-mono text-sm text-zinc-100">
              {created.secret}
            </code>
            <CopyButton text={created.secret} label="Copy key" />
          </div>
          {secretSnippets.map((snippet) => (
            <div key={snippet.id} className="mt-4">
              <p className="mb-2 text-xs text-emerald-200/80">
                Connect Claude Code right away:
              </p>
              <CodeBlock code={snippet.code} label={snippet.language} />
            </div>
          ))}
        </div>
      ) : null}

      <form onSubmit={createKey} className={`${surfaceClass} mb-6 p-5`}>
        <h2 className="mb-4 text-sm font-semibold text-zinc-100">
          Create a new key
        </h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="key-label" className={labelClass}>
              Label
            </label>
            <input
              id="key-label"
              type="text"
              required
              maxLength={80}
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="laptop / claude-code / ci"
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
            Create key
          </button>
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          {activeCount} active {activeCount === 1 ? "key" : "keys"} currently.
        </p>
      </form>

      {keys.length === 0 ? (
        <EmptyState
          title="No API keys yet"
          description="Create a key, copy the secret while it is shown, and paste it into your MCP client config."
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
                  <button
                    type="button"
                    onClick={() => revokeKey(key)}
                    disabled={busy}
                    className={btn.danger}
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                    Revoke
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
