import {
  AlertTriangle,
  ArrowRight,
  Cable,
  Check,
  FlaskConical,
  KeyRound,
  Lock,
  ScrollText,
  Server,
  Terminal,
} from "lucide-react";
import Link from "next/link";
import { btn, surfaceClass } from "@/components/ui";

const FEATURES = [
  {
    icon: Server,
    title: "One endpoint, every server",
    body: "Register stdio and remote HTTP MCP servers once, then point every client at /api/mcp instead of juggling configs.",
  },
  {
    icon: KeyRound,
    title: "Per-tool controls",
    body: "Choose exactly which tools are exposed. Tool names are namespaced as server__tool so nothing collides.",
  },
  {
    icon: AlertTriangle,
    title: "Drift detection",
    body: "Every discovery hashes tool schemas and descriptions. If an upstream tool changes, it is flagged for review.",
  },
  {
    icon: Lock,
    title: "Encrypted credentials",
    body: "Environment variables and auth headers are encrypted at rest with AES-256-GCM and never returned by the API.",
  },
  {
    icon: ScrollText,
    title: "API keys and logs",
    body: "Create API keys, revoke them instantly, and inspect an audit trail of gateway calls, discovery runs, and key events.",
  },
  {
    icon: FlaskConical,
    title: "Playground",
    body: "Call any discovered tool with editable JSON arguments and see the raw result before wiring it into an agent.",
  },
];

const STEPS = [
  {
    number: "01",
    title: "Add your servers",
    body: "Start a stdio command like npx or connect to a remote HTTP MCP URL. Secret env vars and headers stay encrypted in local SQLite.",
  },
  {
    number: "02",
    title: "Review discovered tools",
    body: "Discovery lists tools, hashes their schemas and descriptions, and lets you disable anything you do not want exposed. Changes get flagged.",
  },
  {
    number: "03",
    title: "Connect any client",
    body: "Create an API key and paste one config snippet into Claude Code, Cursor, or the SDK of your choice.",
  },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-1 flex-col">
      <header className="sticky top-0 z-20 border-b border-zinc-900/80 bg-zinc-950/80 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 md:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950">
              <Cable className="h-4.5 w-4.5" strokeWidth={2.4} />
            </span>
            <span className="text-sm font-semibold tracking-tight">MCPort</span>
          </Link>
          <nav className="flex items-center gap-2">
            <Link href="/login" className={btn.ghost}>
              Sign in
            </Link>
            <Link href="/register" className={btn.primary}>
              Get started
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid w-full max-w-6xl gap-12 px-5 pt-16 pb-20 md:grid-cols-[1.05fr_0.95fr] md:items-center md:px-8 md:pt-24 md:pb-28">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-900/60 bg-emerald-950/40 px-3 py-1 text-xs font-medium text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Local-first MCP gateway
            </span>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-zinc-50 sm:text-5xl">
              Every MCP server.
              <br />
              <span className="text-emerald-400">One local endpoint.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-zinc-400">
              MCPort sits between your AI clients and your MCP servers. Add
              servers once, control which tools are exposed, watch for schema
              drift, and connect any client with a single API key.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/register" className={btn.primary}>
                Start running MCPort
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/login" className={btn.secondary}>
                I already have an account
              </Link>
            </div>
            <ul className="mt-8 grid gap-2 text-sm text-zinc-400 sm:grid-cols-2">
              {[
                "Runs on your machine",
                "SQLite storage, no external services",
                "AES-256-GCM encrypted secrets",
                "MIT licensed",
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-4">
            <div className={`${surfaceClass} overflow-hidden`}>
              <div className="flex items-center gap-2 border-b border-zinc-800/80 bg-zinc-900/70 px-4 py-2.5">
                <Terminal className="h-3.5 w-3.5 text-zinc-500" />
                <span className="font-mono text-xs text-zinc-400">
                  client config
                </span>
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-zinc-300">
                <code>{`{
  "mcpServers": {
    "mcport": {
      "url": "http://localhost:3000/api/mcp",
      "headers": {
        "Authorization": "Bearer mcport_..."
      }
    }
  }
}`}</code>
              </pre>
            </div>

            <div className={`${surfaceClass} overflow-hidden`}>
              <div className="flex items-center gap-2 border-b border-zinc-800/80 bg-zinc-900/70 px-4 py-2.5">
                <Cable className="h-3.5 w-3.5 text-zinc-500" />
                <span className="font-mono text-xs text-zinc-400">
                  tools/list through MCPort
                </span>
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-zinc-300">
                <code>{`filesystem__read_file
filesystem__list_directory
github__search_issues
postgres__query`}</code>
              </pre>
            </div>
          </div>
        </section>

        <section className="border-y border-zinc-900/80 bg-zinc-950/50">
          <div className="mx-auto w-full max-w-6xl px-5 py-20 md:px-8">
            <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">
              How it works
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-zinc-400">
              Three steps from a pile of server configs to one gateway your
              clients can share.
            </p>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {STEPS.map((step) => (
                <div key={step.number} className={`${surfaceClass} p-6`}>
                  <span className="font-mono text-xs text-emerald-400">
                    {step.number}
                  </span>
                  <h3 className="mt-3 text-base font-semibold text-zinc-100">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                    {step.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-5 py-20 md:px-8">
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">
            Everything a local gateway should do
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-zinc-400">
            Focused features for one developer, without hosted infrastructure in
            the middle.
          </p>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className={`${surfaceClass} p-6`}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-emerald-400">
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-zinc-100">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                    {feature.body}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="border-t border-zinc-900/80">
          <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-6 px-5 py-16 md:flex-row md:items-center md:px-8">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">
                Your servers. Your data. Your machine.
              </h2>
              <p className="mt-2 max-w-xl text-sm text-zinc-400">
                Spin up MCPort locally in under a minute and connect your first
                MCP server.
              </p>
            </div>
            <Link href="/register" className={btn.primary}>
              Get started
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-900/80">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-5 py-8 text-sm text-zinc-500 sm:flex-row sm:items-center sm:justify-between md:px-8">
          <span className="flex items-center gap-2">
            <Cable className="h-4 w-4" />
            MCPort
          </span>
          <span>MIT License · Runs locally · Self-hosted by design</span>
        </div>
      </footer>
    </div>
  );
}
