"use client";

import { Bell, Check, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Badge,
  EmptyState,
  PageHeader,
  btn,
  surfaceClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/client";
import { formatDateTime } from "@/lib/format";
import type { NotificationRow } from "@/lib/db";

export function NotificationsClient({
  notifications,
  unreadCount,
}: {
  notifications: NotificationRow[];
  unreadCount: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function markRead(id: string) {
    setBusy(true);
    try {
      await apiFetch("/api/notifications", {
        method: "PATCH",
        body: JSON.stringify({ id }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function markAll() {
    setBusy(true);
    try {
      await apiFetch("/api/notifications", {
        method: "PATCH",
        body: JSON.stringify({ all: true }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Team changes and account activity for this hub."
        actions={
          unreadCount > 0 ? (
            <button
              type="button"
              onClick={markAll}
              disabled={busy}
              className={btn.secondary}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              Mark all read
            </button>
          ) : null
        }
      />

      {notifications.length === 0 ? (
        <EmptyState
          title="No notifications yet"
          description="Invites, team changes, and share-link activity will appear here."
        />
      ) : (
        <div className={`${surfaceClass} divide-y divide-zinc-800/70`}>
          {notifications.map((item) => (
            <div
              key={item.id}
              className={
                item.readAt
                  ? "flex flex-wrap items-start justify-between gap-3 px-5 py-4"
                  : "flex flex-wrap items-start justify-between gap-3 bg-emerald-500/5 px-5 py-4"
              }
            >
              <div className="flex min-w-0 gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-800 bg-zinc-950 text-zinc-400">
                  <Bell className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-zinc-100">
                      {item.title}
                    </p>
                    {item.readAt ? null : <Badge tone="emerald">new</Badge>}
                  </div>
                  {item.body ? (
                    <p className="mt-1 text-xs text-zinc-400">{item.body}</p>
                  ) : null}
                  <p className="mt-1 text-[11px] text-zinc-600">
                    {formatDateTime(item.createdAt)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {item.link ? (
                  <Link
                    href={item.link}
                    className={btn.secondary}
                    onClick={() => {
                      if (!item.readAt) void markRead(item.id);
                    }}
                  >
                    Open
                  </Link>
                ) : null}
                {item.readAt ? null : (
                  <button
                    type="button"
                    onClick={() => markRead(item.id)}
                    disabled={busy}
                    className={btn.ghost}
                  >
                    Mark read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
