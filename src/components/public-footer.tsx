import { Cable } from "lucide-react";
import Link from "next/link";

const PRODUCT_LINKS = [
  { href: "/#why", label: "Why MCPort" },
  { href: "/search", label: "Search" },
  { href: "/pricing", label: "Pricing" },
  { href: "/documentation", label: "Documentation" },
];

const LEGAL_LINKS = [
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Service" },
  { href: "/commercial-disclosure", label: "Commercial Disclosure" },
];

const CONTACT_LINKS = [
  { href: "/contact", label: "Contact Us" },
  { href: "/documentation", label: "Documentation" },
];

export function PublicFooter() {
  return (
    <footer className="border-t border-zinc-900/80">
      <div className="mx-auto w-full max-w-6xl px-5 py-12 md:px-8">
        <div className="grid gap-10 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div>
            <span className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950">
                <Cable className="h-4 w-4" strokeWidth={2.4} />
              </span>
              MCPort
            </span>
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-zinc-500">
              One place to connect, configure, and monitor the MCP servers your
              AI clients depend on.
            </p>
            <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-400/80">
              MCP servers — managed, not scattered.
            </p>
          </div>

          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
              Product
            </p>
            <nav className="mt-3 flex flex-col gap-2 text-xs text-zinc-500">
              {PRODUCT_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="hover:text-zinc-200"
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          </div>

          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
              Legal
            </p>
            <nav className="mt-3 flex flex-col gap-2 text-xs text-zinc-500">
              {LEGAL_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="hover:text-zinc-200"
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          </div>

          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
              Contact
            </p>
            <nav className="mt-3 flex flex-col gap-2 text-xs text-zinc-500">
              {CONTACT_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="hover:text-zinc-200"
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      </div>
      <div className="border-t border-zinc-900/80">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-5 py-5 text-[11px] text-zinc-600 sm:flex-row sm:items-center sm:justify-between md:px-8">
          <span>© 2026 MCPort. All rights reserved.</span>
          <span>Connect · Configure · Monitor</span>
        </div>
      </div>
    </footer>
  );
}
