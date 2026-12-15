import type { ReactNode } from "react";
import { Sidebar } from "@/components/sidebar";
import { requireUser } from "@/lib/session";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  return (
    <div className="flex min-h-screen flex-1 flex-col md:flex-row">
      <Sidebar user={user} />
      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-6xl px-5 py-8 md:px-9 md:py-10">
          {children}
        </div>
      </main>
    </div>
  );
}
