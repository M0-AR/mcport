"use client";

import {
  Copy,
  Loader2,
  Search,
  ShieldCheck,
  Store,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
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
import type { CatalogCategory, CatalogEntry } from "@/lib/catalog";

const CATEGORIES: Array<CatalogCategory | "all"> = [
  "all",
  "Communication",
  "Productivity",
  "Developer tools",
  "Data",
];

export function CatalogClient({
  entries,
  installed,
  installs,
}: {
  entries: CatalogEntry[];
  installed: Record<string, string>;
  installs: Record<string, number>;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [added, setAdded] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CatalogCategory | "all">("all");
  const [sortBy, setSortBy] = useState<"popular" | "name">("popular");
  const [slack, setSlack] = useState<CatalogEntry | null>(null);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [scopes, setScopes] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function installEntry(
    entry: CatalogEntry,
    payload: Record<string, unknown>,
  ) {
    setBusyId(entry.id);
    setNotice(null);
    setError(null);
    try {
      const data = await apiFetch<{ server: { id: string; name: string } }>(
        "/api/servers",
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
      );
      setAdded((current) => ({ ...current, [entry.id]: data.server.id }));
      setNotice(
        `${entry.name} installed. Open it to authenticate with OAuth and discover its tools.`,
      );
      router.refresh();
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Install failed");
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function install(entry: CatalogEntry) {
    if (entry.requiresOwnApp) {
      setSlack(entry);
      setScopes(entry.scopes ?? "");
      setClientId("");
      setClientSecret("");
      setModalError(null);
      setCopied(false);
      return;
    }
    await installEntry(
      entry,
      entry.transport === "stdio"
        ? {
            name: entry.name,
            transport: "stdio",
            command: entry.command,
            args: entry.args ?? [],
            catalogId: entry.id,
          }
        : {
            name: entry.name,
            transport: "http",
            url: entry.url,
            catalogId: entry.id,
          },
    );
  }

  async function installSlack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!slack) return;
    if (!clientId.trim() || !clientSecret.trim()) {
      setModalError("Client ID and client secret are required.");
      return;
    }
    setModalError(null);
    const ok = await installEntry(slack, {
      name: slack.name,
      transport: "http",
      url: slack.url,
      catalogId: slack.id,
      oauthClientId: clientId.trim(),
      oauthClientSecret: clientSecret,
      oauthScopes: scopes.trim() || undefined,
    });
    if (ok) setSlack(null);
  }

  async function copyRedirect() {
    const redirect = `${window.location.origin}/api/oauth/callback`;
    try {
      await navigator.clipboard.writeText(redirect);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const term = query.trim().toLowerCase();
  const visible = entries
    .filter((entry) => category === "all" || entry.category === category)
    .filter((entry) =>
      term
        ? [entry.name, entry.description, entry.provider, entry.category]
            .join(" ")
            .toLowerCase()
            .includes(term)
        : true,
    )
    .sort((a, b) =>
      sortBy === "popular"
        ? (installs[b.id] ?? 0) - (installs[a.id] ?? 0) ||
          a.name.localeCompare(b.name)
        : a.name.localeCompare(b.name),
    );

  return (
    <div>
      <PageHeader
        title="Catalog"
        description="Install well-known remote MCP servers. After installing, open the server to authenticate and discover its tools."
      />

      {notice ? <Notice>{notice}</Notice> : null}
      {error ? <Notice tone="red">{error}</Notice> : null}

      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search MCP servers"
            className={`${inputClass} pl-9`}
          />
        </div>
        <select
          aria-label="Filter by category"
          value={category}
          onChange={(event) =>
            setCategory(event.target.value as CatalogCategory | "all")
          }
          className={`${inputClass} sm:w-48`}
        >
          {CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {item === "all" ? "All categories" : item}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort servers"
          value={sortBy}
          onChange={(event) =>
            setSortBy(event.target.value as "popular" | "name")
          }
          className={`${inputClass} sm:w-44`}
        >
          <option value="popular">Most installed</option>
          <option value="name">Name</option>
        </select>
      </div>

      {visible.length === 0 ? (
        <div className={`${surfaceClass} p-6 text-sm text-zinc-500`}>
          No servers match &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {visible.map((entry) => {
            const serverId = added[entry.id] ?? installed[entry.id];
            const busy = busyId === entry.id;
            const count = installs[entry.id] ?? 0;
            return (
              <div key={entry.id} className={`${surfaceClass} p-5`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-400">
                      <Store className="h-4 w-4" />
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-zinc-100">
                        {entry.name}
                      </h2>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-zinc-500">
                        <UserRound className="h-3 w-3 shrink-0" />
                        {entry.provider}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {entry.official ? (
                          <Badge tone="emerald">Official</Badge>
                        ) : null}
                        <Badge tone="zinc">{entry.category}</Badge>
                        <span className="flex items-center gap-1 text-[11px] text-zinc-500">
                          <ShieldCheck className="h-3 w-3" />
                          {entry.transport === "stdio" ? "STDIO" : "OAuth"}
                        </span>
                      </div>
                    </div>
                  </div>
                  {serverId ? <Badge tone="emerald">installed</Badge> : null}
                </div>

                <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                  {entry.description}
                </p>
                <p className="mt-2 break-all font-mono text-[11px] text-zinc-600">
                  {entry.transport === "stdio"
                    ? [entry.command, ...(entry.args ?? [])].join(" ")
                    : entry.url}
                </p>
                <p className="mt-2 text-[11px] text-zinc-500">
                  {count} {count === 1 ? "installation" : "installations"}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {serverId ? (
                    <Link
                      href={`/servers/${serverId}`}
                      className={btn.secondary}
                    >
                      Open server
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => install(entry)}
                      disabled={busy}
                      className={btn.primary}
                    >
                      {busy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Store className="h-4 w-4" />
                      )}
                      Install
                    </button>
                  )}
                  {entry.requiresOwnApp ? (
                    <span className="text-[11px] text-zinc-500">
                      Requires your own OAuth app
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {slack && slack.url ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:items-center">
          <form
            onSubmit={installSlack}
            className={`${surfaceClass} my-8 w-full max-w-xl p-5`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-zinc-100">
                  Install Slack
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  Slack&apos;s MCP server uses user tokens, so it requires your
                  own Slack OAuth app. Create an app from the manifest at{" "}
                  <a
                    href="https://api.slack.com/apps"
                    target="_blank"
                    rel="noreferrer"
                    className="text-emerald-300 underline decoration-emerald-500/40 hover:text-emerald-200"
                  >
                    api.slack.com/apps
                  </a>{" "}
                  with MCP enabled and user scopes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSlack(null)}
                className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">
                Redirect URL
              </p>
              <div className="mt-1 flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all font-mono text-[11px] text-zinc-300">
                  {window.location.origin}/api/oauth/callback
                </code>
                <button
                  type="button"
                  onClick={copyRedirect}
                  className={btn.secondary}
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <p className="mt-2 text-[11px] text-zinc-500">
                Add this URL to the Slack app&apos;s OAuth redirect URLs before
                installing.
              </p>
            </div>

            {modalError ? <Notice tone="red">{modalError}</Notice> : null}

            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="slack-client-id" className={labelClass}>
                  Client ID
                </label>
                <input
                  id="slack-client-id"
                  value={clientId}
                  onChange={(event) => setClientId(event.target.value)}
                  className={`${inputClass} font-mono text-xs`}
                  required
                />
              </div>
              <div>
                <label htmlFor="slack-client-secret" className={labelClass}>
                  Client secret
                </label>
                <input
                  id="slack-client-secret"
                  type="password"
                  autoComplete="off"
                  value={clientSecret}
                  onChange={(event) => setClientSecret(event.target.value)}
                  className={`${inputClass} font-mono text-xs`}
                  required
                />
              </div>
              <div>
                <label htmlFor="slack-scopes" className={labelClass}>
                  User scopes
                </label>
                <textarea
                  id="slack-scopes"
                  rows={4}
                  value={scopes}
                  onChange={(event) => setScopes(event.target.value)}
                  className={`${inputClass} font-mono text-xs`}
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  Space separated. These match the user scopes in the manifest.
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={busyId === slack.id}
                className={btn.primary}
              >
                {busyId === slack.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Store className="h-4 w-4" />
                )}
                Install Slack
              </button>
              <button
                type="button"
                onClick={() => setSlack(null)}
                className={btn.secondary}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
