"use client";

import clsx from "clsx";
import {
  Bell,
  Cable,
  Check,
  ChevronDown,
  FlaskConical,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Plus,
  ScrollText,
  Search,
  Server,
  Settings,
  Share2,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { NotificationBell } from "@/components/notification-bell";
import { authClient } from "@/lib/auth-client";
import { apiFetch } from "@/lib/client";
import type { SessionUser } from "@/lib/session";

const NAV_GROUPS = [
  {
    label: "Hub",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/playground", label: "MCP Playground", icon: FlaskConical },
      { href: "/servers", label: "MCP Servers", icon: Server },
      { href: "/search", label: "Search", icon: Search },
      { href: "/notifications", label: "Notifications", icon: Bell },
      { href: "/keys", label: "API Keys", icon: KeyRound },
      { href: "/providers", label: "AI Provider Keys", icon: Sparkles },
    ],
  },
  {
    label: "Global",
    items: [
      { href: "/logs", label: "Logs", icon: ScrollText },
      { href: "/teams", label: "Teams", icon: Users },
      { href: "/sharing", label: "Sharing", icon: Share2 },
    ],
  },
];

type HubSummary = { id: string; name: string };

function BrandMark() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950">
        <Cable className="h-4.5 w-4.5" strokeWidth={2.4} />
      </span>
      <span className="text-sm font-semibold tracking-tight text-zinc-100">
        MCPort
      </span>
    </Link>
  );
}

function HubMenu({
  hubs,
  activeHubId,
  onSwitch,
  onCreate,
  disabled,
  compact = false,
}: {
  hubs: HubSummary[];
  activeHubId: string;
  onSwitch: (hubId: string) => void;
  onCreate: () => void;
  disabled: boolean;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const active = hubs.find((hub) => hub.id === activeHubId);

  return (
    <div className="relative min-w-0 flex-1">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={disabled}
        aria-expanded={open}
        className={clsx(
          "flex w-full items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-left text-xs text-zinc-200 outline-none transition hover:border-zinc-700 disabled:opacity-60",
          compact ? "" : "py-2",
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="sr-only">Active hub: </span>
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-emerald-500/15 text-[10px] font-semibold uppercase text-emerald-300">
            {(active?.name ?? "H").slice(0, 1)}
          </span>
          <span className="truncate font-medium">{active?.name ?? "Hub"}</span>
        </span>
        <ChevronDown
          className={clsx("h-3.5 w-3.5 shrink-0 text-zinc-500", open && "rotate-180")}
        />
      </button>

      {open ? (
        <>
          <button
            type="button"
            aria-label="Close hub menu"
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="absolute left-0 top-full z-50 mt-1 w-full min-w-52 overflow-hidden rounded-lg border border-zinc-700 bg-zinc-900 p-1.5 shadow-xl shadow-black/40">
            <p className="px-2 py-1 text-[10px] font-medium uppercase tracking-wide text-zinc-500">
              Your hubs
            </p>
            <div className="max-h-56 overflow-y-auto">
              {hubs.map((hub) => (
                <button
                  key={hub.id}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    if (hub.id !== activeHubId) onSwitch(hub.id);
                  }}
                  className={clsx(
                    "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition",
                    hub.id === activeHubId
                      ? "bg-emerald-500/10 text-emerald-300"
                      : "text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100",
                  )}
                >
                  <span className="truncate">{hub.name}</span>
                  {hub.id === activeHubId ? (
                    <Check className="h-3.5 w-3.5 shrink-0" />
                  ) : null}
                </button>
              ))}
            </div>
            <div className="my-1 border-t border-zinc-800" />
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onCreate();
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs font-medium text-zinc-200 transition hover:bg-zinc-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Create new hub
            </button>
            <Link
              href="/hubs"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
            >
              <Settings className="h-3.5 w-3.5" />
              Manage hubs
            </Link>
          </div>
        </>
      ) : null}
    </div>
  );
}

export function Sidebar({
  user,
  hubs,
  activeHubId,
  initialUnread,
}: {
  user: SessionUser;
  hubs: HubSummary[];
  activeHubId: string;
  initialUnread: number;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [switchingHub, setSwitchingHub] = useState(false);
  const [creatingHub, setCreatingHub] = useState(false);
  const [hubName, setHubName] = useState("");
  const [hubError, setHubError] = useState<string | null>(null);
  const [hubBusy, setHubBusy] = useState(false);
  const flatNav = NAV_GROUPS.flatMap((group) => group.items);

  async function signOut() {
    setSigningOut(true);
    try {
      await authClient.signOut();
    } catch {
      return;
    }
    router.push("/login");
    router.refresh();
  }

  async function switchHub(hubId: string) {
    if (hubId === activeHubId) return;
    setSwitchingHub(true);
    try {
      await apiFetch("/api/hubs", {
        method: "PUT",
        body: JSON.stringify({ hubId }),
      });
      router.refresh();
    } finally {
      setSwitchingHub(false);
    }
  }

  async function createHub(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hubName.trim()) {
      setHubError("Hub name is required.");
      return;
    }
    setHubBusy(true);
    setHubError(null);
    try {
      await apiFetch("/api/hubs", {
        method: "POST",
        body: JSON.stringify({ name: hubName.trim() }),
      });
      setHubName("");
      setCreatingHub(false);
      router.refresh();
    } catch (caught) {
      setHubError(caught instanceof Error ? caught.message : "Could not create hub");
    } finally {
      setHubBusy(false);
    }
  }

  function isActive(href: string) {
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <>
      <header className="border-b border-zinc-800/80 bg-zinc-950/90 px-4 pt-4 pb-2 backdrop-blur md:hidden">
        <div className="flex items-center justify-between">
          <BrandMark />
          <div className="flex items-center gap-2">
            <NotificationBell initialUnread={initialUnread} />
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-zinc-400 hover:text-zinc-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
        <div className="mt-2">
          <p className="mb-1 px-1 text-[10px] font-medium uppercase tracking-wider text-zinc-600">
            Hubs
          </p>
          <div className="flex items-center gap-2">
            <HubMenu
              hubs={hubs}
              activeHubId={activeHubId}
              onSwitch={switchHub}
              onCreate={() => setCreatingHub(true)}
              disabled={switchingHub}
              compact
            />
            <button
              type="button"
              onClick={() => setCreatingHub(true)}
              aria-label="Create new hub"
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-zinc-800 px-2 py-1.5 text-xs text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
            >
              <Plus className="h-3.5 w-3.5" />
              New
            </button>
          </div>
        </div>
        <nav className="mt-3 flex gap-1 overflow-x-auto pb-1">
          {flatNav.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={clsx(
                  "flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition",
                  active
                    ? "bg-zinc-800 text-zinc-50"
                    : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <aside className="hidden w-60 shrink-0 flex-col border-r border-zinc-800/80 bg-zinc-950/60 md:flex">
        <div className="flex h-16 items-center justify-between border-b border-zinc-800/80 px-5">
          <BrandMark />
          <NotificationBell initialUnread={initialUnread} />
        </div>

        <div className="border-b border-zinc-800/80 p-3">
          <p className="mb-1.5 px-1 text-[10px] font-medium uppercase tracking-wider text-zinc-600">
            Hubs
          </p>
          <HubMenu
            hubs={hubs}
            activeHubId={activeHubId}
            onSwitch={switchHub}
            onCreate={() => setCreatingHub(true)}
            disabled={switchingHub}
          />
        </div>

        <nav className="flex flex-1 flex-col gap-5 overflow-y-auto p-3">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="mb-1.5 px-3 text-[10px] font-medium uppercase tracking-wider text-zinc-600">
                {group.label}
              </p>
              <div className="flex flex-col gap-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={clsx(
                        "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition",
                        active
                          ? "bg-emerald-500/10 text-emerald-300"
                          : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-zinc-800/80 p-3">
          <div className="flex items-center gap-2.5 px-1">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-xs font-semibold text-zinc-200">
              {(user.name?.trim() || user.email).slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              {user.name ? (
                <p className="truncate text-xs font-medium text-zinc-200">
                  {user.name}
                </p>
              ) : null}
              <p className="truncate text-[11px] text-zinc-500" title={user.email}>
                {user.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="mt-2 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-100 disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" />
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </aside>

      {creatingHub ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={createHub}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-hub-title"
            className="w-full max-w-md rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl shadow-black/50"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="create-hub-title" className="text-base font-semibold text-zinc-100">
                  Create Hub
                </h2>
                <p className="mt-1 text-xs text-zinc-500">
                  Add a new hub to organize your work.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCreatingHub(false);
                  setHubError(null);
                }}
                aria-label="Close"
                className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4">
              <label
                htmlFor="new-hub-name"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-zinc-400"
              >
                Hub name
              </label>
              <input
                id="new-hub-name"
                value={hubName}
                onChange={(event) => setHubName(event.target.value)}
                maxLength={60}
                placeholder="Product team"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/20"
              />
              {hubError ? (
                <p className="mt-2 text-xs text-red-300">{hubError}</p>
              ) : null}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCreatingHub(false);
                  setHubError(null);
                }}
                className="inline-flex items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={hubBusy}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-3.5 py-2 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {hubBusy ? "Creating…" : "Create"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
