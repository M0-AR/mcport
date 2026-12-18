import type { ReactNode } from "react";
import { Sidebar } from "@/components/sidebar";
import { getActiveHub, listHubs } from "@/lib/hubs";
import { unreadNotificationCount } from "@/lib/notifications";
import { requireUser } from "@/lib/session";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const active = await getActiveHub(user.id);
  const hubs = listHubs(user.id).map(({ id, name }) => ({ id, name }));
  return (
    <div className="flex min-h-screen flex-1 flex-col md:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-emerald-500 focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-zinc-950"
      >
        Skip to content
      </a>
      <Sidebar
        user={user}
        hubs={hubs}
        activeHubId={active.id}
        initialUnread={unreadNotificationCount(user.id)}
      />
      <main id="main-content" className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-6xl px-5 py-8 md:px-9 md:py-10">
          {children}
        </div>
      </main>
    </div>
  );
}
