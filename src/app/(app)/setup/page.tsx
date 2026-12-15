import { ArrowRight, Lock } from "lucide-react";
import Link from "next/link";
import { CopyButton } from "@/components/copy-button";
import {
  CodeBlock,
  PageHeader,
  btn,
  surfaceClass,
} from "@/components/ui";
import { getConfig } from "@/lib/config";
import { requireUser } from "@/lib/session";
import { buildSnippets, gatewayUrl } from "@/lib/snippets";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  await requireUser();
  const { appUrl } = getConfig();
  const url = gatewayUrl(appUrl);
  const snippets = buildSnippets(appUrl, "mcport_YOUR_KEY");

  return (
    <div>
      <PageHeader
        title="Setup guide"
        description="Connect any MCP client to your local gateway in a couple of minutes."
        actions={
          <Link href="/keys" className={btn.primary}>
            Create an API key
            <ArrowRight className="h-4 w-4" />
          </Link>
        }
      />

      <div className="space-y-6">
        <section className={`${surfaceClass} p-5`}>
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/15 font-mono text-[11px] font-semibold text-emerald-300">
              1
            </span>
            <h2 className="text-base font-semibold text-zinc-100">
              Create an API key
            </h2>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            Keys authenticate clients to the gateway. Open{" "}
            <Link
              href="/keys"
              className="text-emerald-400 hover:text-emerald-300"
            >
              API keys
            </Link>
            , create one with a label like &quot;claude-code&quot;, and copy the
            secret
            while it is shown — only its hash is stored afterward.
          </p>
        </section>

        <section className={`${surfaceClass} p-5`}>
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/15 font-mono text-[11px] font-semibold text-emerald-300">
              2
            </span>
            <h2 className="text-base font-semibold text-zinc-100">
              Point clients at your gateway
            </h2>
          </div>
          <div className="mt-3 flex flex-col gap-2 rounded-lg border border-zinc-800 bg-zinc-950 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
                Gateway endpoint
              </p>
              <code className="mt-0.5 block break-all font-mono text-sm text-emerald-300">
                {url}
              </code>
            </div>
            <CopyButton
              text={url}
              label="Copy URL"
              className={`${btn.secondary} shrink-0`}
            />
          </div>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">
            Replace{" "}
            <code className="font-mono text-xs text-zinc-300">
              mcport_YOUR_KEY
            </code>{" "}
            in the snippets below with a real key. Tools are exposed as{" "}
            <code className="font-mono text-xs text-zinc-300">
              &lt;server&gt;__&lt;tool&gt;
            </code>{" "}
            so names from different servers never collide.
          </p>
        </section>

        {snippets.map((snippet) => (
          <section key={snippet.id} className={`${surfaceClass} p-5`}>
            <h2 className="text-base font-semibold text-zinc-100">
              {snippet.title}
            </h2>
            <p className="mt-1 mb-3 max-w-2xl text-sm leading-relaxed text-zinc-400">
              {snippet.description}
            </p>
            <CodeBlock code={snippet.code} label={snippet.language} />
          </section>
        ))}

        <section className={`${surfaceClass} p-5`}>
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-zinc-500" />
            <h2 className="text-base font-semibold text-zinc-100">
              Security notes
            </h2>
          </div>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-zinc-400">
            <li>
              MCPort is designed to run on localhost. If you expose it on a
              network, put it behind HTTPS and restrict access at the network
              layer.
            </li>
            <li>
              API keys are stored as SHA-256 hashes and displayed only once.
              Revoking a key takes effect immediately.
            </li>
            <li>
              Upstream environment variables and request headers are encrypted
              at rest with AES-256-GCM and never returned by the API.
            </li>
            <li>
              Disabling a server or a tool removes it from the tools/list
              response for connected clients and returns an error if called by
              name.
            </li>
            <li>
              Keep your <code className="font-mono text-xs text-zinc-300">data/</code>{" "}
              directory private — it contains the SQLite database and, if you
              do not set <code className="font-mono text-xs text-zinc-300">MCPORT_SECRET</code>, the
              generated master key.
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
