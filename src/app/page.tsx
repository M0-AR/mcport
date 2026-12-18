import {
  Activity,
  ArrowRight,
  Bot,
  Cable,
  Check,
  Database,
  FolderGit2,
  Globe,
  KeyRound,
  Laptop,
  Lock,
  MessageSquare,
  Search,
  Server,
  Share2,
  ShieldCheck,
  Terminal,
  Users,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { DemoPlayer } from "@/components/demo-player";
import { PublicFooter } from "@/components/public-footer";
import { PublicHeader } from "@/components/public-header";
import { Badge, btn, surfaceClass } from "@/components/ui";
import { getSessionUser } from "@/lib/session";

const FEATURES = [
  {
    icon: Server,
    title: "Every server, one hub",
    body: "Register local STDIO processes and remote HTTP servers side by side. Enable, disable, and organize them per hub.",
  },
  {
    icon: Wrench,
    title: "Tool-level control",
    body: "Discover tools, review schemas, catch upstream drift, and choose exactly which tools are exposed on the gateway.",
  },
  {
    icon: KeyRound,
    title: "Keys and providers",
    body: "Issue hub-scoped API keys for clients and connect Anthropic, OpenAI, or Google models for the Playground.",
  },
  {
    icon: Users,
    title: "Teams and roles",
    body: "Invite teammates to a hub with owner, admin, or member roles. Teams and sharing controls stay close to the work.",
  },
  {
    icon: Share2,
    title: "Safe read-only sharing",
    body: "Share a hub or a single server with a revocable read-only link. No account is needed to view a shared page.",
  },
  {
    icon: Activity,
    title: "Audit trail and search",
    body: "Inspect gateway calls, discovery runs, and key events. Browse the MCP catalog with ratings and activity counts.",
  },
];

const STEPS = [
  {
    number: "01",
    title: "Connect",
    body: "Add a remote MCP server, install one from the catalog, or run a local command. Secrets are encrypted before storage.",
  },
  {
    number: "02",
    title: "Configure",
    body: "Authenticate with OAuth when needed, discover tools, and disable anything you do not want exposed through the gateway.",
  },
  {
    number: "03",
    title: "Monitor",
    body: "Use the Playground to test tools with real models, then follow every gateway call and key event in the logs.",
  },
];

const SECURITY = [
  "AES-256-GCM encrypted credentials and provider keys",
  "Hashed API keys with one-time secret display",
  "Owner and admin controls for team changes and share links",
  "Revocable read-only hub and server share links",
  "OAuth client registration and token storage",
  "Hub-scoped data with session checks on every route",
];

export default async function Home() {
  const user = await getSessionUser();
  const signedIn = Boolean(user);
  return (
    <div className="flex min-h-screen flex-1 flex-col">
      <PublicHeader signedIn={signedIn} />

      <main className="flex-1">
        <section className="mx-auto grid w-full max-w-6xl gap-12 px-5 pt-16 pb-20 md:grid-cols-[1.05fr_0.95fr] md:items-center md:px-8 md:pt-24 md:pb-24">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-900/60 bg-emerald-950/40 px-3 py-1 text-xs font-medium text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              The MCP control plane
            </span>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-zinc-50 sm:text-5xl lg:text-6xl">
              All Your MCPs,
              <br />
              <span className="text-emerald-400">Centrally Managed.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-zinc-400">
              MCPort is the control plane for your Model Context Protocol
              servers. Connect remote and local servers, configure tools, and
              monitor every call from one hub.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href={signedIn ? "/dashboard" : "/register"}
                className={btn.primary}
              >
                Get started
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="#demo" className={btn.secondary}>
                Watch demo
              </Link>
            </div>
            <ul className="mt-8 grid gap-2 text-sm text-zinc-400 sm:grid-cols-2">
              {[
                "Remote HTTP and local STDIO",
                "Playground with real models",
                "Team hubs and share links",
                "Self-hosted with SQLite",
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className={`${surfaceClass} p-5`}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
                  <Cable className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-zinc-100">
                    Production Hub
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Connected · Configured · Monitored
                  </p>
                </div>
              </div>
              <Badge tone="emerald">3 active</Badge>
            </div>
            <div className="mt-4 space-y-3">
              {[
                { name: "GitHub", type: "Streamable HTTP", tools: "18 tools", tone: "sky" as const },
                { name: "Playwright", type: "STDIO", tools: "12 tools", tone: "emerald" as const },
                { name: "Slack", type: "Streamable HTTP", tools: "8 tools", tone: "sky" as const },
              ].map((server) => (
                <div
                  key={server.name}
                  className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-emerald-300">
                      <Server className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-200">
                        {server.name}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {server.type} · {server.tools}
                      </p>
                    </div>
                  </div>
                  <Badge tone={server.tone}>Active</Badge>
                </div>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {[
                { label: "Requests", value: "2.4k" },
                { label: "Servers", value: "3" },
                { label: "APIs", value: "2" },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-center"
                >
                  <p className="text-lg font-semibold text-zinc-100">
                    {stat.value}
                  </p>
                  <p className="text-[10px] uppercase tracking-wide text-zinc-500">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-900/50 bg-emerald-950/20 px-3 py-2 text-xs text-emerald-200">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Secrets encrypted at rest. API keys stored as hashes.
            </div>
          </div>
        </section>

        <section
          id="why"
          className="border-y border-zinc-900/80 bg-zinc-950/50"
        >
          <div className="mx-auto w-full max-w-6xl px-5 py-20 md:px-8">
            <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">
              Why MCPort
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-zinc-400">
              MCP clients multiply fast. MCPort gives every server a shared
              home, clear controls, and a visible history.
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
          </div>
        </section>

        <section id="demo" className="border-b border-zinc-900/80">
          <div className="mx-auto w-full max-w-4xl px-5 py-20 md:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-emerald-400">
                Demo
              </p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-zinc-50">
                See MCPort in action.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                Part 1: Add and test MCP servers. A short walkthrough of
                registering a server, checking its tools, and routing it
                through the gateway.
              </p>
            </div>
            <div className="mt-10">
              <DemoPlayer />
            </div>
          </div>
        </section>

        <section
          id="how-it-works"
          className="mx-auto w-full max-w-6xl px-5 py-20 md:px-8"
        >
          <div className="grid gap-10 md:grid-cols-[1fr_360px] md:items-start">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-emerald-400">
                How it works
              </p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-zinc-50">
                Connect, configure, monitor
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-zinc-400">
                Add any MCP server once, expose a single endpoint to every
                client, and keep credentials out of client configs.
              </p>
              <div className="mt-8 space-y-4">
                {STEPS.map((step) => (
                  <div key={step.number} className={`${surfaceClass} p-5`}>
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-900/60 bg-emerald-950/30 font-mono text-xs text-emerald-300">
                        {step.number}
                      </span>
                      <h3 className="text-base font-semibold text-zinc-100">
                        {step.title}
                      </h3>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                      {step.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className={`${surfaceClass} p-5`}>
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                  Dataflow
                </span>
                <Badge tone="emerald">One endpoint</Badge>
              </div>
              <p className="mt-5 text-center text-[10px] uppercase tracking-wide text-zinc-500">
                MCP clients
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {[
                  { icon: Bot, label: "Chat" },
                  { icon: Laptop, label: "Desktop" },
                  { icon: Terminal, label: "CLI" },
                ].map((item) => {
                  const ItemIcon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-2 text-center"
                    >
                      <ItemIcon className="mx-auto h-4 w-4 text-zinc-400" />
                      <p className="mt-1 text-[10px] text-zinc-500">
                        {item.label}
                      </p>
                    </div>
                  );
                })}
              </div>
              <div className="mx-auto my-2 h-5 w-px bg-zinc-700" />
              <div className="rounded-xl border border-emerald-900/60 bg-emerald-950/20 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                    <Cable className="h-4 w-4 text-emerald-300" />
                    MCPort gateway
                  </span>
                  <span className="flex items-center gap-1 text-[10px] text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    online
                  </span>
                </div>
                <div className="mt-3 space-y-1.5">
                  {[
                    { name: "github__*", tools: "18 tools" },
                    { name: "playwright__*", tools: "12 tools" },
                    { name: "slack__*", tools: "8 tools" },
                    { name: "postgres__*", tools: "6 tools" },
                  ].map((row) => (
                    <div
                      key={row.name}
                      className="flex items-center justify-between gap-2 rounded-md border border-zinc-800 bg-zinc-950/60 px-2 py-1.5"
                    >
                      <span className="truncate font-mono text-[10px] text-zinc-400">
                        {row.name}
                      </span>
                      <span className="text-[10px] text-zinc-500">
                        {row.tools}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="mx-auto my-2 h-5 w-px bg-zinc-700" />
              <p className="text-center text-[10px] uppercase tracking-wide text-zinc-500">
                MCP servers
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {[
                  { icon: FolderGit2, label: "GitHub" },
                  { icon: MessageSquare, label: "Slack" },
                  { icon: Database, label: "Postgres" },
                  { icon: Globe, label: "Web" },
                ].map((item) => {
                  const ItemIcon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950/60 px-2 py-1.5"
                    >
                      <ItemIcon className="h-3.5 w-3.5 text-emerald-300" />
                      <span className="text-[10px] text-zinc-400">
                        {item.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-zinc-900/80 bg-zinc-950/50">
          <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-20 md:grid-cols-[0.9fr_1.1fr] md:px-8">
            <div>
              <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-emerald-900/60 bg-emerald-950/30 text-emerald-300">
                <Lock className="h-5 w-5" />
              </span>
              <h2 className="mt-4 text-2xl font-semibold tracking-tight text-zinc-50">
                Built for teams, secured by design
              </h2>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-zinc-400">
                Credentials stay encrypted, API keys are never stored in plain
                text, and every hub boundary is enforced on the server.
              </p>
              <Link href="/documentation" className={`${btn.secondary} mt-6`}>
                Read the documentation
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {SECURITY.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 rounded-lg border border-zinc-800/80 bg-zinc-950/50 p-3.5 text-sm text-zinc-300"
                >
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-5 py-20 md:px-8">
          <div className={`${surfaceClass} flex flex-col items-start justify-between gap-6 p-8 md:flex-row md:items-center`}>
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">
                Your MCP servers, finally in one place.
              </h2>
              <p className="mt-2 max-w-xl text-sm text-zinc-400">
                Create a hub, connect your first server, and invite your team.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href={signedIn ? "/dashboard" : "/register"}
                className={btn.primary}
              >
                Get started
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/search" className={btn.secondary}>
                <Search className="h-4 w-4" />
                Browse servers
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
