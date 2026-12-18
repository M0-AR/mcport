"use client";

import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Filter,
  Flame,
  Loader2,
  Search,
  Star,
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
import type { CallWindows, RatingSummary } from "@/lib/ratings";

const CATEGORIES: Array<CatalogCategory | "all"> = [
  "all",
  "Communication",
  "Productivity",
  "Developer tools",
  "Data",
];

type SortKey = "popular" | "rating" | "trending" | "name";
type TransportFilter = "all" | "http" | "stdio";
type WindowKey = "day" | "week" | "month";

const WINDOWS: Array<{ id: WindowKey; label: string }> = [
  { id: "day", label: "24h" },
  { id: "week", label: "7d" },
  { id: "month", label: "30d" },
];

function ratingLabel(summary: RatingSummary | undefined): string {
  if (!summary || summary.count === 0) return "Not rated yet";
  return `${summary.average.toFixed(1)} (${summary.count})`;
}

function endpointLabel(entry: CatalogEntry): string {
  if (entry.transport === "stdio") {
    return [entry.command, ...(entry.args ?? [])].filter(Boolean).join(" ");
  }
  return entry.url ?? "";
}

function transportLabel(entry: CatalogEntry): string {
  return entry.transport === "stdio" ? "STDIO" : "Streamable HTTP";
}

export function SearchClient({
  entries,
  installed,
  installs,
  ratings,
  calls,
  signedIn,
  appUrl,
}: {
  entries: CatalogEntry[];
  installed: Record<string, string>;
  installs: Record<string, number>;
  ratings: Record<string, RatingSummary>;
  calls: Record<string, CallWindows>;
  signedIn: boolean;
  appUrl: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CatalogCategory | "all">("all");
  const [sortBy, setSortBy] = useState<SortKey>("popular");
  const [transport, setTransport] = useState<TransportFilter>("all");
  const [officialOnly, setOfficialOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [windowKey, setWindowKey] = useState<WindowKey>("week");
  const [metric, setMetric] = useState<"installs" | "calls">("installs");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [expandedDescription, setExpandedDescription] = useState<string | null>(
    null,
  );
  const [installEntry, setInstallEntry] = useState<CatalogEntry | null>(null);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [scopes, setScopes] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const redirectUrl = `${appUrl.replace(/\/+$/, "")}/api/oauth/callback`;
  const [localRatings, setLocalRatings] = useState(ratings);
  const [localInstalled, setLocalInstalled] = useState(installed);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const callsFor = (entry: CatalogEntry) =>
    calls[entry.id] ?? (entry.url ? calls[entry.url] : undefined);

  const term = query.trim().toLowerCase();
  const filtered = entries
    .filter((entry) => category === "all" || entry.category === category)
    .filter((entry) => transport === "all" || entry.transport === transport)
    .filter((entry) => !officialOnly || entry.official)
    .filter((entry) =>
      term
        ? [
            entry.name,
            entry.description,
            entry.provider,
            entry.category,
            endpointLabel(entry),
          ]
            .join(" ")
            .toLowerCase()
            .includes(term)
        : true,
    )
    .sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "rating") {
        return (
          (localRatings[b.id]?.average ?? 0) -
            (localRatings[a.id]?.average ?? 0) ||
          (localRatings[b.id]?.count ?? 0) - (localRatings[a.id]?.count ?? 0) ||
          a.name.localeCompare(b.name)
        );
      }
      if (sortBy === "trending") {
        return (
          (callsFor(b)?.[windowKey] ?? 0) - (callsFor(a)?.[windowKey] ?? 0) ||
          a.name.localeCompare(b.name)
        );
      }
      return (
        (installs[b.id] ?? 0) - (installs[a.id] ?? 0) ||
        a.name.localeCompare(b.name)
      );
    });

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const startItem =
    filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, filtered.length);

  const trending = [...entries]
    .sort((a, b) => {
      if (metric === "installs") {
        return (installs[b.id] ?? 0) - (installs[a.id] ?? 0);
      }
      return (callsFor(b)?.[windowKey] ?? 0) - (callsFor(a)?.[windowKey] ?? 0);
    })
    .slice(0, 5);

  async function rate(entry: CatalogEntry, value: number) {
    if (!value) return;
    setBusyId(entry.id);
    setError(null);
    try {
      const data = await apiFetch<{ summary: RatingSummary }>("/api/ratings", {
        method: "POST",
        body: JSON.stringify({ catalogId: entry.id, rating: value }),
      });
      setLocalRatings((current) => ({ ...current, [entry.id]: data.summary }));
      setNotice(`Saved a ${value}-star rating for ${entry.name}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save rating");
    } finally {
      setBusyId(null);
    }
  }

  function openInstall(entry: CatalogEntry) {
    if (!signedIn) return;
    if (entry.requiresOwnApp) {
      setInstallEntry(entry);
      setScopes(entry.scopes ?? "");
      setClientId("");
      setClientSecret("");
      setModalError(null);
      setCopied(false);
      return;
    }
    void install(entry);
  }

  async function install(entry: CatalogEntry) {
    if (!signedIn) return;
    setBusyId(entry.id);
    setError(null);
    try {
      const payload =
        entry.transport === "stdio"
          ? {
              name: entry.name,
              description: entry.description,
              transport: "stdio",
              command: entry.command,
              args: entry.args ?? [],
              catalogId: entry.id,
            }
          : {
              name: entry.name,
              description: entry.description,
              transport: "http",
              url: entry.url,
              catalogId: entry.id,
            };
      const data = await apiFetch<{ server: { id: string } }>("/api/servers", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setLocalInstalled((current) => ({
        ...current,
        [entry.id]: data.server.id,
      }));
      setNotice(`${entry.name} installed. Open the server to discover its tools.`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Install failed");
    } finally {
      setBusyId(null);
    }
  }

  async function installOwnApp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!installEntry) return;
    if (!clientId.trim() || !clientSecret.trim()) {
      setModalError("Client ID and client secret are required.");
      return;
    }
    setModalError(null);
    setBusyId(installEntry.id);
    try {
      const data = await apiFetch<{ server: { id: string } }>("/api/servers", {
        method: "POST",
        body: JSON.stringify({
          name: installEntry.name,
          description: installEntry.description,
          transport: "http",
          url: installEntry.url,
          catalogId: installEntry.id,
          oauthClientId: clientId.trim(),
          oauthClientSecret: clientSecret,
          oauthScopes: scopes.trim() || undefined,
        }),
      });
      setLocalInstalled((current) => ({
        ...current,
        [installEntry.id]: data.server.id,
      }));
      setNotice(
        `${installEntry.name} installed. Open it to finish authentication.`,
      );
      setInstallEntry(null);
      router.refresh();
    } catch (caught) {
      setModalError(caught instanceof Error ? caught.message : "Install failed");
    } finally {
      setBusyId(null);
    }
  }

  async function copyRedirect() {
    try {
      await navigator.clipboard.writeText(redirectUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div>
      <PageHeader title="Search" description="Search across all content" />

      {notice ? <Notice>{notice}</Notice> : null}
      {error ? <Notice tone="red">{error}</Notice> : null}

      <div className="mb-5 grid gap-3 lg:grid-cols-[1fr_380px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            placeholder="Search MCP servers, categories, or endpoints"
            aria-label="Search MCP servers"
            className={`${inputClass} rounded-full py-2.5 pl-10`}
          />
        </div>
        <div className="relative flex gap-2">
          <select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value as CatalogCategory | "all");
              setPage(1);
            }}
            aria-label="Category"
            className={`${inputClass} rounded-full`}
          >
            {CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item === "all" ? "All categories" : item}
              </option>
            ))}
          </select>
          <select
            value={sortBy}
            onChange={(event) => {
              setSortBy(event.target.value as SortKey);
              setPage(1);
            }}
            aria-label="Sort by"
            className={`${inputClass} rounded-full`}
          >
            <option value="popular">Most installed</option>
            <option value="rating">Top rated</option>
            <option value="trending">Trending</option>
            <option value="name">Name</option>
          </select>
          <button
            type="button"
            onClick={() => setShowFilters((open) => !open)}
            aria-expanded={showFilters}
            className={`${btn.secondary} shrink-0 rounded-full`}
          >
            <Filter className="h-4 w-4" />
            Filter
          </button>
          {showFilters ? (
            <>
              <button
                type="button"
                aria-label="Close filters"
                className="fixed inset-0 z-20 cursor-default"
                onClick={() => setShowFilters(false)}
              />
              <div className="absolute right-0 top-full z-30 mt-2 w-72 rounded-xl border border-zinc-800 bg-zinc-900 p-4 shadow-xl shadow-black/40">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-zinc-100">
                    Filters
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowFilters(false)}
                    aria-label="Close filters"
                    className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-4">
                  <span className={labelClass}>Transport</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "all", label: "All" },
                        { id: "http", label: "HTTP" },
                        { id: "stdio", label: "STDIO" },
                      ] as Array<{ id: TransportFilter; label: string }>
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setTransport(item.id);
                          setPage(1);
                        }}
                        className={
                          transport === item.id
                            ? "rounded-md border border-emerald-500/50 bg-emerald-500/10 px-2 py-1.5 text-xs font-medium text-emerald-300"
                            : "rounded-md border border-zinc-800 bg-zinc-950/50 px-2 py-1.5 text-xs text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                        }
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                  <input
                    type="checkbox"
                    checked={officialOnly}
                    onChange={(event) => {
                      setOfficialOnly(event.target.checked);
                      setPage(1);
                    }}
                    className="h-4 w-4 accent-emerald-500"
                  />
                  Official servers only
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setTransport("all");
                    setOfficialOnly(false);
                    setPage(1);
                  }}
                  className="mt-4 text-xs text-zinc-500 hover:text-zinc-200"
                >
                  Clear filters
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>

      <p className="mb-4 text-sm font-medium text-zinc-300">
        {filtered.length} {filtered.length === 1 ? "MCP Server" : "MCP Servers"}
      </p>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_280px]">
        <div>
          {visible.length === 0 ? (
            <div className={`${surfaceClass} p-6 text-sm text-zinc-500`}>
              No servers match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visible.map((entry) => {
                const serverId = localInstalled[entry.id];
                const busy = busyId === entry.id;
                const summary = localRatings[entry.id];
                const installCount = installs[entry.id] ?? 0;
                const callCount = callsFor(entry)?.[windowKey] ?? 0;
                return (
                  <div
                    key={entry.id}
                    className={`${surfaceClass} flex flex-col p-4`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-emerald-300">
                          <Store className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <h2 className="truncate text-sm font-semibold text-zinc-100">
                            {entry.name}
                          </h2>
                          <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-zinc-500">
                            <UserRound className="h-3 w-3 shrink-0" />
                            {entry.provider}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <Badge tone="zinc">{transportLabel(entry)}</Badge>
                            {entry.official ? (
                              <Badge tone="emerald">Official</Badge>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>

                    <p
                      className={`mt-3 flex-1 text-sm leading-relaxed text-zinc-400 ${
                        expandedDescription === entry.id ? "" : "line-clamp-3"
                      }`}
                    >
                      {entry.description}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedDescription(
                          expandedDescription === entry.id ? null : entry.id,
                        )
                      }
                      className="mt-1 self-start text-[11px] font-medium text-zinc-500 hover:text-zinc-200"
                    >
                      {expandedDescription === entry.id
                        ? "Show Less"
                        : "Show More"}
                    </button>
                    {expandedDescription === entry.id ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                        <span className="rounded border border-zinc-800 px-2 py-0.5">
                          {entry.category}
                        </span>
                        <span className="rounded border border-zinc-800 px-2 py-0.5">
                          {entry.transport === "http"
                            ? "Streamable HTTP"
                            : "STDIO"}
                        </span>
                        {entry.requiresOwnApp ? (
                          <span className="rounded border border-amber-500/40 px-2 py-0.5 text-amber-300">
                            Requires your own app
                          </span>
                        ) : null}
                        <span className="break-all font-mono">
                          {endpointLabel(entry)}
                        </span>
                      </div>
                    ) : null}
                    <p className="mt-2 text-[11px] text-zinc-500">
                      {installCount}{" "}
                      {installCount === 1 ? "installation" : "installations"} ·{" "}
                      {callCount} {callCount === 1 ? "call" : "calls"} in{" "}
                      {WINDOWS.find((item) => item.id === windowKey)?.label}
                    </p>

                    {expanded === entry.id ? (
                      <div className="mt-3 rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
                        <p className="break-all font-mono text-[11px] text-zinc-400">
                          {endpointLabel(entry)}
                        </p>
                        <p className="mt-2 text-[11px] text-zinc-500">
                          {entry.requiresOwnApp
                            ? "Requires your own OAuth app. Open the Catalog for setup instructions."
                            : entry.transport === "stdio"
                              ? "Runs as a local STDIO process. Review environment variables and filesystem access after installing."
                              : "Remote server with OAuth support. Install it, then authenticate and discover tools."}
                        </p>
                      </div>
                    ) : null}

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-800/70 pt-3">
                      <div className="flex items-center gap-1.5 text-[11px] text-amber-300">
                        <Star className="h-3 w-3" />
                        {ratingLabel(summary)}
                      </div>
                      {signedIn ? (
                        <select
                          value={summary?.mine ?? ""}
                          onChange={(event) =>
                            void rate(entry, Number(event.target.value))
                          }
                          disabled={busy}
                          aria-label={`Rate ${entry.name}`}
                          className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-300"
                        >
                          <option value="">Rate</option>
                          {[5, 4, 3, 2, 1].map((value) => (
                            <option key={value} value={value}>
                              {value} star{value === 1 ? "" : "s"}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <Link
                          href="/login"
                          className="text-[11px] text-zinc-500 hover:text-zinc-200"
                        >
                          Sign in to rate
                        </Link>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {serverId ? (
                        <Link
                          href={`/servers/${serverId}`}
                          className={`${btn.secondary} flex-1`}
                        >
                          Open server
                        </Link>
                      ) : signedIn ? (
                        <button
                          type="button"
                          onClick={() => openInstall(entry)}
                          disabled={busy}
                          className={`${btn.primary} flex-1`}
                        >
                          {busy ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Store className="h-4 w-4" />
                          )}
                          Install
                        </button>
                      ) : (
                        <Link
                          href={`/register?next=${encodeURIComponent("/search")}`}
                          className={`${btn.primary} flex-1`}
                        >
                          Sign up to install
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setExpanded(expanded === entry.id ? null : entry.id)
                        }
                        className={btn.secondary}
                      >
                        {expanded === entry.id ? "Hide" : "Details"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {filtered.length > 0 ? (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/70 pt-4">
              <p className="text-xs text-zinc-500">
                Showing {startItem}–{endItem} of {filtered.length}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs text-zinc-500">
                  Items per page
                  <select
                    value={pageSize}
                    onChange={(event) => {
                      setPageSize(Number(event.target.value));
                      setPage(1);
                    }}
                    className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-xs text-zinc-300 outline-none focus:border-emerald-500/60"
                  >
                    {[12, 24, 48].map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPage(Math.max(1, currentPage - 1))}
                    disabled={currentPage === 1}
                    aria-label="Previous page"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  {Array.from({ length: pages }, (_, index) => index + 1).map(
                    (pageNumber) => (
                      <button
                        key={pageNumber}
                        type="button"
                        onClick={() => setPage(pageNumber)}
                        aria-current={
                          currentPage === pageNumber ? "page" : undefined
                        }
                        className={
                          currentPage === pageNumber
                            ? "h-8 min-w-8 rounded-lg bg-emerald-500 px-2 text-xs font-semibold text-zinc-950"
                            : "h-8 min-w-8 rounded-lg border border-zinc-800 px-2 text-xs text-zinc-400 hover:border-zinc-700 hover:text-zinc-100"
                        }
                      >
                        {pageNumber}
                      </button>
                    ),
                  )}
                  <button
                    type="button"
                    onClick={() => setPage(Math.min(pages, currentPage + 1))}
                    disabled={currentPage === pages}
                    aria-label="Next page"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <aside className={`${surfaceClass} p-4`}>
          <div className="flex items-start gap-2">
            <Flame className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Trending Servers
              </h2>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Most active servers in Last 7 days
              </p>
            </div>
          </div>
          <div className="mt-3 flex gap-1 rounded-lg border border-zinc-800 bg-zinc-950/60 p-1">
            {WINDOWS.map((window) => (
              <button
                key={window.id}
                type="button"
                onClick={() => setWindowKey(window.id)}
                className={
                  windowKey === window.id
                    ? "flex-1 rounded-md bg-zinc-800 px-2 py-1 text-[11px] font-medium text-zinc-100"
                    : "flex-1 rounded-md px-2 py-1 text-[11px] text-zinc-500 hover:text-zinc-200"
                }
              >
                {window.label}
              </button>
            ))}
          </div>
          <div className="mt-2 flex gap-1">
            {(["installs", "calls"] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setMetric(item)}
                className={
                  metric === item
                    ? "rounded-md bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300"
                    : "rounded-md px-2.5 py-1 text-[11px] text-zinc-500 hover:text-zinc-200"
                }
              >
                {item === "installs" ? "Installs" : "Calls"}
              </button>
            ))}
          </div>
          <ol className="mt-4 space-y-3">
            {trending.map((entry, index) => {
              const entryInstalls = installs[entry.id] ?? 0;
              const entryCalls = callsFor(entry)?.[windowKey] ?? 0;
              return (
                <li key={entry.id} className="flex items-start gap-2">
                  <span className="mt-0.5 w-4 text-right font-mono text-[11px] text-zinc-600">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-xs font-medium text-zinc-200">
                        {entry.name}
                      </p>
                      {entry.official ? (
                        <Badge tone="emerald">Official</Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-zinc-500">
                      <UserRound className="h-3 w-3 shrink-0" />
                      {entry.provider}
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      {entryInstalls}{" "}
                      {entryInstalls === 1 ? "install" : "installs"} ·{" "}
                      {entryCalls} {entryCalls === 1 ? "call" : "calls"}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </aside>
      </div>

      {installEntry ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:items-center">
          <form
            onSubmit={installOwnApp}
            className={`${surfaceClass} my-8 w-full max-w-xl p-5`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-zinc-100">
                  Install Server
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  {installEntry.name} requires your own OAuth app. Create the
                  app with the callback URL and scopes below, then paste its
                  credentials here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInstallEntry(null)}
                aria-label="Close"
                className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="install-server-name" className={labelClass}>
                  Server Name
                </label>
                <input
                  id="install-server-name"
                  value={installEntry.name}
                  readOnly
                  className={`${inputClass} text-zinc-400`}
                />
              </div>
              <div>
                <label
                  htmlFor="install-server-description"
                  className={labelClass}
                >
                  Description
                </label>
                <textarea
                  id="install-server-description"
                  value={installEntry.description}
                  readOnly
                  rows={2}
                  className={`${inputClass} text-zinc-400`}
                />
              </div>
              <div>
                <label htmlFor="install-server-url" className={labelClass}>
                  Server URL
                </label>
                <input
                  id="install-server-url"
                  value={installEntry.url ?? ""}
                  readOnly
                  className={`${inputClass} font-mono text-xs text-zinc-400`}
                />
              </div>
              <div>
                <span className={labelClass}>OAuth Callback URL</span>
                <div className="flex items-center gap-2">
                  <input
                    value={redirectUrl}
                    readOnly
                    className={`${inputClass} font-mono text-xs`}
                  />
                  <button
                    type="button"
                    onClick={() => void copyRedirect()}
                    className={`${btn.secondary} shrink-0`}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="install-client-id" className={labelClass}>
                  Client ID
                </label>
                <input
                  id="install-client-id"
                  value={clientId}
                  onChange={(event) => setClientId(event.target.value)}
                  className={`${inputClass} font-mono text-xs`}
                  required
                />
              </div>
              <div>
                <label htmlFor="install-client-secret" className={labelClass}>
                  Client Secret
                </label>
                <input
                  id="install-client-secret"
                  type="password"
                  autoComplete="off"
                  value={clientSecret}
                  onChange={(event) => setClientSecret(event.target.value)}
                  className={`${inputClass} font-mono text-xs`}
                  required
                />
              </div>
              <div>
                <label htmlFor="install-scopes" className={labelClass}>
                  OAuth Scopes
                </label>
                <textarea
                  id="install-scopes"
                  rows={4}
                  value={scopes}
                  onChange={(event) => setScopes(event.target.value)}
                  className={`${inputClass} font-mono text-xs`}
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  Space separated. These match the scopes enabled on your OAuth
                  app.
                </p>
              </div>
            </div>

            {modalError ? (
              <div className="mt-4">
                <Notice tone="red">{modalError}</Notice>
              </div>
            ) : null}

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={busyId === installEntry.id}
                className={btn.primary}
              >
                {busyId === installEntry.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Store className="h-4 w-4" />
                )}
                Install Server
              </button>
              <button
                type="button"
                onClick={() => setInstallEntry(null)}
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
