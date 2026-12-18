"use client";

import {
  AlertTriangle,
  Check,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CopyButton } from "@/components/copy-button";
import { FilesPanel } from "@/components/files-panel";
import { ServerForm } from "@/components/server-form";
import {
  Badge,
  EmptyState,
  Notice,
  btn,
  inputClass,
  labelClass,
  surfaceClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/client";
import { formatDateTime, relativeTime, truncateText } from "@/lib/format";
import type {
  DiscoveryResult,
  SerializedPrimitive,
  SerializedServer,
  SerializedTool,
} from "@/lib/types";

const TABS = [
  { id: "overview", label: "Server Details" },
  { id: "configuration", label: "Configuration" },
  { id: "notes", label: "Notes" },
  { id: "instructions", label: "Custom Instructions" },
  { id: "files", label: "Files" },
  { id: "resources", label: "Resources" },
  { id: "templates", label: "Resource Templates" },
  { id: "prompts", label: "Prompts" },
  { id: "tools", label: "Tools" },
] as const;

type TabId = (typeof TABS)[number]["id"] | "access";

type AccessMember = {
  userId: string;
  email: string;
  name: string;
  allowed: boolean;
};

const READ_ONLY_TABS = new Set<TabId>([
  "overview",
  "resources",
  "templates",
  "prompts",
  "tools",
]);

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

function PrimitiveList({
  items,
  emptyTitle,
  emptyDescription,
}: {
  items: SerializedPrimitive[];
  emptyTitle: string;
  emptyDescription: string;
}) {
  if (items.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }
  return (
    <div className={`${surfaceClass} divide-y divide-zinc-800/70`}>
      {items.map((item) => (
        <div key={item.id} className="p-5">
          <code className="break-all font-mono text-sm text-emerald-300">
            {item.name}
          </code>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            {item.description ?? (
              <span className="italic text-zinc-600">
                No description provided by the server.
              </span>
            )}
          </p>
          <details className="mt-3 text-xs">
            <summary className="cursor-pointer select-none text-zinc-500 hover:text-zinc-300">
              Details
            </summary>
            <pre className="mt-2 max-h-72 overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
              {JSON.stringify(item.payload, null, 2)}
            </pre>
          </details>
        </div>
      ))}
    </div>
  );
}

function TextEditor({
  serverId,
  field,
  title,
  description,
  placeholder,
  initial,
}: {
  serverId: string;
  field: "notes" | "customInstructions";
  title: string;
  description: string;
  placeholder: string;
  initial: string | null;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initial ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      await apiFetch(`/api/servers/${serverId}`, {
        method: "PATCH",
        body: JSON.stringify({ [field]: value }),
      });
      setSaved(true);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={`${surfaceClass} p-5`}>
      <h2 className="text-sm font-semibold text-zinc-100">{title}</h2>
      <p className="mt-1 text-xs text-zinc-500">{description}</p>
      <textarea
        rows={10}
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setSaved(false);
        }}
        placeholder={placeholder}
        className={`${inputClass} mt-3 font-mono text-xs`}
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className={btn.primary}
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          Save
        </button>
        {saved ? (
          <span className="text-xs text-emerald-300">Saved.</span>
        ) : null}
        {error ? <span className="text-xs text-red-300">{error}</span> : null}
      </div>
    </div>
  );
}

function OAuthPanel({
  server,
  onNotice,
}: {
  server: SerializedServer;
  onNotice: (text: string) => void;
}) {
  const router = useRouter();
  const [clientId, setClientId] = useState(server.oauthClientId ?? "");
  const [clientSecret, setClientSecret] = useState("");
  const [scopes, setScopes] = useState(server.oauthScopes ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [authorizationUrl, setAuthorizationUrl] = useState<string | null>(null);

  async function save() {
    setBusy("save");
    setError(null);
    try {
      await apiFetch(`/api/servers/${server.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          oauthClientId: clientId,
          oauthClientSecret: clientSecret || undefined,
          oauthScopes: scopes,
        }),
      });
      setClientSecret("");
      onNotice("OAuth settings saved.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save");
    } finally {
      setBusy(null);
    }
  }

  async function clear() {
    const confirmed = window.confirm(
      "Clear the OAuth client and tokens for this server? You will need to authenticate again.",
    );
    if (!confirmed) return;
    setBusy("clear");
    setError(null);
    try {
      await apiFetch(`/api/servers/${server.id}`, {
        method: "PATCH",
        body: JSON.stringify({ clearOAuth: true }),
      });
      setClientId("");
      setClientSecret("");
      setScopes("");
      setAuthorizationUrl(null);
      onNotice("OAuth credentials cleared.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not clear");
    } finally {
      setBusy(null);
    }
  }

  async function authenticate() {
    setBusy("auth");
    setError(null);
    try {
      const data = await apiFetch<{
        authorizationUrl?: string;
        authorized?: boolean;
      }>(`/api/servers/${server.id}/oauth/start`, { method: "POST" });
      if (data.authorized) {
        onNotice("OAuth connected with the saved credentials.");
        router.refresh();
        return;
      }
      if (!data.authorizationUrl) {
        throw new Error("The authorization URL was not returned");
      }
      setAuthorizationUrl(data.authorizationUrl);
      const popup = window.open(
        data.authorizationUrl,
        "mcport-oauth",
        "width=560,height=760",
      );
      if (!popup) {
        setError("The popup was blocked. Use the authorization link below.");
      } else {
        onNotice("Finish authorizing in the popup, then run Discover.");
      }
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not start OAuth",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className={`${surfaceClass} p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
          <ShieldCheck className="h-4 w-4 text-emerald-300" />
          OAuth
        </h2>
        {server.oauthConnected ? (
          <Badge tone="emerald">connected</Badge>
        ) : (
          <Badge tone="zinc">not connected</Badge>
        )}
      </div>
      <p className="mt-1 text-xs text-zinc-500">
        MCPort runs the OAuth flow and dynamic client registration. Leave the
        client ID and secret blank to register automatically, or paste
        credentials from the provider if you already have them.
      </p>

      {error ? <Notice tone="red">{error}</Notice> : null}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="oauth-client-id" className={labelClass}>
            Client ID
          </label>
          <input
            id="oauth-client-id"
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            placeholder="Auto-registered if blank"
            className={`${inputClass} font-mono text-xs`}
          />
        </div>
        <div>
          <label htmlFor="oauth-client-secret" className={labelClass}>
            Client secret
          </label>
          <input
            id="oauth-client-secret"
            type="password"
            autoComplete="off"
            value={clientSecret}
            onChange={(event) => setClientSecret(event.target.value)}
            placeholder={
              server.hasOAuthSecret
                ? "A secret is saved. Paste a new one to replace it."
                : "Optional"
            }
            className={`${inputClass} font-mono text-xs`}
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="oauth-scopes" className={labelClass}>
            Scopes
          </label>
          <input
            id="oauth-scopes"
            value={scopes}
            onChange={(event) => setScopes(event.target.value)}
            placeholder="Space separated, for example: read write"
            className={`${inputClass} font-mono text-xs`}
          />
        </div>
      </div>

      {authorizationUrl ? (
        <p className="mt-3 text-xs text-zinc-400">
          Popup blocked?{" "}
          <a
            href={authorizationUrl}
            target="_blank"
            rel="noreferrer"
            className="text-emerald-300 underline decoration-emerald-500/40 hover:text-emerald-200"
          >
            Open the authorization page
          </a>
          .
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={authenticate}
          disabled={busy !== null}
          className={btn.primary}
        >
          {busy === "auth" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ShieldCheck className="h-4 w-4" />
          )}
          Authenticate
        </button>
        <button
          type="button"
          onClick={save}
          disabled={busy !== null}
          className={btn.secondary}
        >
          {busy === "save" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          Save
        </button>
        <button
          type="button"
          onClick={clear}
          disabled={busy !== null}
          className={btn.secondary}
        >
          {busy === "clear" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Trash2 className="h-4 w-4" />
          )}
          Clear
        </button>
      </div>

      <p className="mt-3 text-[11px] text-zinc-600">
        After authorizing, run Discover so MCPort reconnects with the saved
        token.
      </p>
    </div>
  );
}

function AccessPanel({
  serverId,
  members,
}: {
  serverId: string;
  members: AccessMember[];
}) {
  const [items, setItems] = useState(members);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggle(userId: string, allowed: boolean) {
    setBusyId(userId);
    setError(null);
    try {
      await apiFetch(`/api/servers/${serverId}/access`, {
        method: "PUT",
        body: JSON.stringify({ userId, allowed }),
      });
      setItems((current) =>
        current.map((item) =>
          item.userId === userId ? { ...item, allowed } : item,
        ),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title="No members to grant yet"
        description="Invite teammates with the member role from the Teams page, then grant them access to this server here. Owners and admins always have access."
        action={
          <Link href="/teams" className={btn.secondary}>
            Open Teams
          </Link>
        }
      />
    );
  }

  return (
    <div className={`${surfaceClass} p-5`}>
      <h2 className="text-sm font-semibold text-zinc-100">Member access</h2>
      <p className="mt-1 text-xs text-zinc-500">
        Owners and admins always have access. Members only see and use servers
        granted here, including through API keys they created.
      </p>
      {error ? (
        <div className="mt-3">
          <Notice tone="red">{error}</Notice>
        </div>
      ) : null}
      <ul className="mt-4 divide-y divide-zinc-800/70">
        {items.map((member) => (
          <li
            key={member.userId}
            className="flex flex-wrap items-center justify-between gap-3 py-3"
          >
            <div className="min-w-0">
              <p className="truncate text-sm text-zinc-200">
                {member.name || member.email}
              </p>
              <p className="truncate text-xs text-zinc-500">{member.email}</p>
            </div>
            <div className="flex items-center gap-3">
              <Badge tone={member.allowed ? "emerald" : "zinc"}>
                {member.allowed ? "Can use" : "No access"}
              </Badge>
              <button
                type="button"
                onClick={() => toggle(member.userId, !member.allowed)}
                disabled={busyId !== null}
                className={btn.secondary}
              >
                {busyId === member.userId ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                {member.allowed ? "Revoke" : "Grant"}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ServerDetailClient({
  server,
  tools,
  primitives,
  canManage,
  accessMembers,
}: {
  server: SerializedServer;
  tools: SerializedTool[];
  primitives: SerializedPrimitive[];
  canManage: boolean;
  accessMembers: AccessMember[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("overview");
  const [name, setName] = useState(server.name);
  const [description, setDescription] = useState(server.description ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [toolBusy, setToolBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: "emerald" | "amber";
    text: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const enabledTools = tools.filter((tool) => tool.enabled).length;
  const resources = primitives.filter((item) => item.kind === "resource");
  const templates = primitives.filter(
    (item) => item.kind === "resource_template",
  );
  const prompts = primitives.filter((item) => item.kind === "prompt");

  const counts: Partial<Record<TabId, number>> = {
    tools: tools.length,
    resources: resources.length,
    templates: templates.length,
    prompts: prompts.length,
  };

  const visibleTabs: Array<{ id: TabId; label: string }> = canManage
    ? [...TABS, { id: "access", label: "Access" }]
    : TABS.filter((item) => READ_ONLY_TABS.has(item.id));

  async function saveHeader(patch: { name?: string; description?: string }) {
    setBusy("header");
    setError(null);
    try {
      await apiFetch(`/api/servers/${server.id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      setNotice({ tone: "emerald", text: "Server configuration updated successfully." });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Update failed");
    } finally {
      setBusy(null);
    }
  }

  function saveName() {
    const next = name.trim();
    if (!next) {
      setName(server.name);
      return;
    }
    if (next === server.name) return;
    void saveHeader({ name: next });
  }

  function saveDescription() {
    const next = description.trim();
    if (next === (server.description ?? "")) return;
    void saveHeader({ description: next });
  }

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
          text: `Discovered ${data.discovery.tools} tools (${data.discovery.added} new, ${data.discovery.changed} changed, ${data.discovery.removed} removed), ${data.discovery.resources} resources, ${data.discovery.prompts} prompts.`,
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
        className="mb-3 inline-flex text-xs font-medium text-zinc-500 hover:text-zinc-200"
      >
        ← Back to Server List
      </Link>

      {canManage ? (
      <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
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
          Discover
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
      ) : null}

      <div className={`${surfaceClass} mb-6 p-5`}>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              onBlur={canManage ? saveName : undefined}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              readOnly={!canManage}
              maxLength={80}
              aria-label="Server name"
              className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-2xl font-semibold tracking-tight text-zinc-50 outline-none transition hover:border-zinc-800 focus:border-emerald-500/60 focus:bg-zinc-950"
            />
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              onBlur={canManage ? saveDescription : undefined}
              readOnly={!canManage}
              rows={2}
              maxLength={500}
              placeholder="Add a description..."
              aria-label="Server description"
              className="mt-1 w-full resize-none rounded-md border border-transparent bg-transparent px-1 py-0.5 text-sm text-zinc-400 placeholder:text-zinc-600 outline-none transition hover:border-zinc-800 focus:border-emerald-500/60 focus:bg-zinc-950"
            />
            <div className="mt-3 flex flex-wrap items-center gap-2 px-1">
              <Badge tone={server.enabled ? "emerald" : "amber"}>
                {server.enabled ? "Active" : "Disabled"}
              </Badge>
              <Badge tone={server.transport === "http" ? "sky" : "zinc"}>
                {server.transport === "http" ? "Streamable HTTP" : "STDIO"}
              </Badge>
              {busy === "header" ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Saving
                </span>
              ) : (
                <span className="text-xs text-zinc-500">
                  {enabledTools} / {tools.length} tools enabled
                </span>
              )}
            </div>
          </div>
          {canManage ? (
          <button
            type="button"
            role="switch"
            aria-checked={server.enabled}
            aria-label={server.enabled ? "Disable server" : "Enable server"}
            onClick={toggleServer}
            disabled={busy !== null}
            className={
              server.enabled
                ? "relative mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full bg-emerald-500 transition disabled:opacity-50"
                : "relative mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full bg-zinc-700 transition disabled:opacity-50"
            }
          >
            <span
              className={
                server.enabled
                  ? "inline-block h-5 w-5 translate-x-5 rounded-full bg-zinc-950 transition"
                  : "inline-block h-5 w-5 translate-x-0.5 rounded-full bg-zinc-300 transition"
              }
            />
          </button>
          ) : null}
        </div>
      </div>

      {!canManage ? (
        <div className="mb-4">
          <Notice tone="emerald">
            You can view and use this server. Only hub owners and admins can
            change its configuration.
          </Notice>
        </div>
      ) : null}
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      {error ? <Notice tone="red">{error}</Notice> : null}

      <div className="overflow-x-auto border-b border-zinc-800/80">
        <div className="flex min-w-max gap-1">
          {visibleTabs.map((item) => {
            const active = tab === item.id;
            const count = counts[item.id];
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={
                  active
                    ? "border-b-2 border-emerald-500 px-3 py-2.5 text-sm font-medium text-emerald-300"
                    : "border-b-2 border-transparent px-3 py-2.5 text-sm font-medium text-zinc-500 hover:text-zinc-200"
                }
              >
                {item.label}
                {count ? (
                  <span className="ml-1.5 text-xs text-zinc-500">{count}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-6">
        {tab === "overview" ? (
          <div className={`${surfaceClass} p-5`}>
            <h2 className="mb-4 text-sm font-semibold text-zinc-100">
              Server Info
            </h2>
            <dl className="divide-y divide-zinc-800/70">
              <div className="grid gap-1 py-3 sm:grid-cols-[170px_1fr] sm:items-center">
                <dt className="text-xs text-zinc-500">UUID</dt>
                <dd className="flex flex-wrap items-center gap-2">
                  <span className="break-all font-mono text-xs text-zinc-300">
                    {server.id}
                  </span>
                  <CopyButton text={server.id} label="Copy" />
                </dd>
              </div>
              <div className="grid gap-1 py-3 sm:grid-cols-[170px_1fr] sm:items-center">
                <dt className="text-xs text-zinc-500">Created</dt>
                <dd className="text-sm text-zinc-300">
                  {formatDateTime(server.createdAt)}
                  <span className="ml-2 text-xs text-zinc-500">
                    ({relativeTime(server.createdAt)})
                  </span>
                </dd>
              </div>
              <div className="grid gap-1 py-3 sm:grid-cols-[170px_1fr] sm:items-center">
                <dt className="text-xs text-zinc-500">Type</dt>
                <dd>
                  <Badge tone={server.transport === "http" ? "sky" : "zinc"}>
                    {server.transport === "http" ? "Streamable HTTP" : "STDIO"}
                  </Badge>
                </dd>
              </div>
              <div className="grid gap-1 py-3 sm:grid-cols-[170px_1fr] sm:items-center">
                <dt className="text-xs text-zinc-500">Status</dt>
                <dd>
                  <Badge tone={server.enabled ? "emerald" : "amber"}>
                    {server.enabled ? "Active" : "Disabled"}
                  </Badge>
                </dd>
              </div>
              <div className="grid gap-1 py-3 sm:grid-cols-[170px_1fr] sm:items-center">
                <dt className="text-xs text-zinc-500">Tool Prefix Slug</dt>
                <dd className="flex flex-wrap items-center gap-2">
                  <code className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-emerald-300">
                    {server.slug}__
                  </code>
                  <Badge tone="emerald">Active</Badge>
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
        ) : null}

        {tab === "files" ? (
          <FilesPanel serverId={server.id} transport={server.transport} />
        ) : null}

        {tab === "configuration" ? (
          <div className="space-y-6">
            <ServerForm
              server={server}
              onSaved={() =>
                setNotice({
                  tone: "emerald",
                  text: "Server configuration saved. Run Discover to refresh the cache.",
                })
              }
            />
            {server.transport === "http" ? (
              <OAuthPanel
                server={server}
                onNotice={(text) => setNotice({ tone: "emerald", text })}
              />
            ) : null}
          </div>
        ) : null}

        {tab === "tools" ? (
          <div>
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
              <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-zinc-100">
                    Discovered Tools
                  </h2>
                  <span className="text-xs text-zinc-500">
                    {enabledTools} of {tools.length} enabled
                  </span>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  {tools.map((tool) => {
                    const busyTool = toolBusy === tool.id;
                    return (
                      <div key={tool.id} className={`${surfaceClass} flex flex-col p-4`}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="break-all text-sm font-semibold text-zinc-100">
                              {tool.name}
                            </p>
                            <p className="mt-0.5 break-all font-mono text-[10px] text-zinc-600">
                              {server.slug}__{tool.name}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {tool.changed ? <Badge tone="amber">changed</Badge> : null}
                            <button
                              type="button"
                              role="switch"
                              aria-checked={tool.enabled}
                              aria-label={`${tool.enabled ? "Disable" : "Enable"} ${tool.name}`}
                              onClick={() => toggleTool(tool)}
                              disabled={busyTool}
                              className={
                                tool.enabled
                                  ? "relative inline-flex h-5 w-9 items-center rounded-full bg-emerald-500 transition disabled:opacity-50"
                                  : "relative inline-flex h-5 w-9 items-center rounded-full bg-zinc-700 transition disabled:opacity-50"
                              }
                            >
                              <span
                                className={
                                  tool.enabled
                                    ? "inline-block h-4 w-4 translate-x-[18px] rounded-full bg-zinc-950 transition"
                                    : "inline-block h-4 w-4 translate-x-0.5 rounded-full bg-zinc-300 transition"
                                }
                              />
                            </button>
                          </div>
                        </div>

                        <p className="mt-3 flex-1 text-sm leading-relaxed text-zinc-400">
                          {tool.description ?? (
                            <span className="text-zinc-600 italic">
                              No description provided by the server.
                            </span>
                          )}
                        </p>

                        {tool.changed ? (
                          <div className="mt-3 rounded-lg border border-amber-800/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                            <p>
                              This tool&apos;s schema or description changed since it
                              was last reviewed.
                            </p>
                            <button
                              type="button"
                              onClick={() => acknowledgeTool(tool)}
                              disabled={busyTool}
                              className={`${btn.secondary} mt-2`}
                            >
                              {busyTool ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Check className="h-4 w-4" />
                              )}
                              Acknowledge
                            </button>
                          </div>
                        ) : null}

                        <SchemaBlock tool={tool} />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : null}

        {tab === "resources" ? (
          <PrimitiveList
            items={resources}
            emptyTitle="No resources discovered"
            emptyDescription="Run Discover to load resources from the upstream server."
          />
        ) : null}

        {tab === "templates" ? (
          <PrimitiveList
            items={templates}
            emptyTitle="No resource templates discovered"
            emptyDescription="Run Discover to load resource templates from the upstream server."
          />
        ) : null}

        {tab === "prompts" ? (
          <PrimitiveList
            items={prompts}
            emptyTitle="No prompts discovered"
            emptyDescription="Run Discover to load prompts from the upstream server."
          />
        ) : null}

        {tab === "notes" ? (
          <TextEditor
            serverId={server.id}
            field="notes"
            title="Notes"
            description="Private notes about this server. Notes stay in your hub and are never sent to the upstream server."
            placeholder="What is this server for? Who owns it?"
            initial={server.notes}
          />
        ) : null}

        {tab === "instructions" ? (
          <TextEditor
            serverId={server.id}
            field="customInstructions"
            title="Custom instructions"
            description="Instructions clients should follow when using this server's tools."
            placeholder="Prefer read-only tools. Ask before deleting anything."
            initial={server.customInstructions}
          />
        ) : null}

        {tab === "access" && canManage ? (
          <AccessPanel serverId={server.id} members={accessMembers} />
        ) : null}
      </div>
    </div>
  );
}
