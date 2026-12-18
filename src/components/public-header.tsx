import { Cable } from "lucide-react";
import Link from "next/link";
import { btn } from "@/components/ui";

export function PublicHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-zinc-900/80 bg-zinc-950/85 backdrop-blur">
      <div className="mx-auto flex min-h-16 w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3 md:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950">
            <Cable className="h-4.5 w-4.5" strokeWidth={2.4} />
          </span>
          <span className="text-sm font-semibold tracking-tight text-zinc-100">
            MCPort
          </span>
        </Link>
        <nav className="flex flex-wrap items-center gap-1 text-sm">
          <Link href="/#why" className={`${btn.ghost} hidden sm:inline-flex`}>
            Why MCPort
          </Link>
          <Link href="/pricing" className={btn.ghost}>
            Pricing
          </Link>
          <Link href="/documentation" className={btn.ghost}>
            Documentation
          </Link>
          <Link href="/search" className={btn.ghost}>
            Search
          </Link>
          {signedIn ? (
            <Link href="/dashboard" className={`${btn.primary} ml-1`}>
              Connect
            </Link>
          ) : (
            <>
              <Link href="/login" className={`${btn.ghost} ml-1`}>
                Sign in
              </Link>
              <Link href="/register" className={btn.primary}>
                Connect
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
