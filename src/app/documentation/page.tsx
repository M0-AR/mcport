import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { PublicFooter } from "@/components/public-footer";
import { PublicHeader } from "@/components/public-header";
import { CodeBlock, btn, surfaceClass } from "@/components/ui";
import { getSessionUser } from "@/lib/session";

const SECTIONS = [
  { href: "#quickstart", label: "Quickstart" },
  { href: "#servers", label: "Add a server" },
  { href: "#gateway", label: "Connect a client" },
  { href: "#oauth", label: "OAuth" },
  { href: "#teams", label: "Teams and sharing" },
];

export default async function DocumentationPage() {
  const user = await getSessionUser();
  return (
    <div className="flex min-h-screen flex-1 flex-col">
      <PublicHeader signedIn={Boolean(user)} />
      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-10 px-5 py-14 md:grid-cols-[220px_1fr] md:px-8">
        <aside className="md:sticky md:top-24 md:self-start">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Documentation
          </p>
          <nav className="mt-3 flex flex-row flex-wrap gap-2 md:flex-col md:gap-1">
            {SECTIONS.map((section) => (
              <a
                key={section.href}
                href={section.href}
                className="rounded-md px-2 py-1.5 text-sm text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
              >
                {section.label}
              </a>
            ))}
          </nav>
        </aside>

        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-50">
            MCPort documentation
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-400">
            Set up a hub, connect MCP servers, and route your AI clients through
            one gateway.
          </p>

          <section id="quickstart" className="mt-12 scroll-mt-24">
            <h2 className="text-xl font-semibold text-zinc-100">Quickstart</h2>
            <ol className="mt-4 space-y-3 text-sm text-zinc-300">
              {[
                "Create an account and open your first hub.",
                "Add a server or install one from the catalog.",
                "Run Discover to cache tools, resources, and prompts.",
                "Create an API key and point your MCP client at the gateway.",
              ].map((step, index) => (
                <li key={step} className="flex items-start gap-3">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 font-mono text-[11px] text-emerald-300">
                    {index + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
            <Link href={user ? "/dashboard" : "/register"} className={`${btn.primary} mt-6`}>
              Open your dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
          </section>

          <section id="servers" className="mt-12 scroll-mt-24">
            <h2 className="text-xl font-semibold text-zinc-100">Add a server</h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">
              MCPort supports remote Streamable HTTP servers and local STDIO
              processes. Open <strong className="text-zinc-200">MCP Servers</strong>{" "}
              and choose Add Server, or browse the Catalog for one-click
              installs.
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className={`${surfaceClass} p-4`}>
                <h3 className="text-sm font-semibold text-zinc-200">
                  Remote HTTP
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  Paste the server URL. Add headers or OAuth details in
                  Configuration when the provider requires them.
                </p>
              </div>
              <div className={`${surfaceClass} p-4`}>
                <h3 className="text-sm font-semibold text-zinc-200">STDIO</h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  Provide a command, arguments, and optional environment
                  variables. Credentials are encrypted at rest.
                </p>
              </div>
            </div>
          </section>

          <section id="gateway" className="mt-12 scroll-mt-24">
            <h2 className="text-xl font-semibold text-zinc-100">
              Connect a client
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">
              Create an API key under{" "}
              <strong className="text-zinc-200">API Keys</strong>. The secret is
              shown once, so copy it before closing the dialog. Point any
              Streamable HTTP MCP client at your MCPort URL.
            </p>
            <div className="mt-5">
              <CodeBlock
                label="client config"
                code={`{
  "mcpServers": {
    "mcport": {
      "url": "http://localhost:3000/api/mcp",
      "headers": {
        "Authorization": "Bearer mcport_..."
      }
    }
  }
}`}
              />
            </div>
            <ul className="mt-5 space-y-2 text-sm text-zinc-300">
              {[
                "API keys are hub-scoped. The active hub decides which servers and tools are exposed.",
                "Tool names are namespaced with the server slug, for example github__search_issues.",
                "Disabling a tool or server removes it from the gateway without deleting its cached schema.",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  {item}
                </li>
              ))}
            </ul>
          </section>

          <section id="oauth" className="mt-12 scroll-mt-24">
            <h2 className="text-xl font-semibold text-zinc-100">OAuth</h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">
              For remote servers that use OAuth, open the server&apos;s
              Configuration tab. Leave the client ID and secret blank to let
              MCPort register automatically, or paste credentials from your
              provider. After authenticating, run Discover again.
            </p>
          </section>

          <section id="teams" className="mt-12 scroll-mt-24">
            <h2 className="text-xl font-semibold text-zinc-100">
              Teams and sharing
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">
              Invite teammates from the Teams page with an owner, admin, or
              member role. Owners and admins can manage invites and share
              links. Share links are read-only and can be revoked at any time.
            </p>
          </section>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
