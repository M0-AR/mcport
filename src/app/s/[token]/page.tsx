import { Cable } from "lucide-react";
import { listServersWithCounts, listToolsForServer } from "@/lib/servers";
import { resolveShare } from "@/lib/shares";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Shared MCP servers — MCPort",
};

function publicUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return "";
  }
}

export default async function SharedPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const resolved = resolveShare(token);

  if (!resolved) {
    return (
      <div className="flex min-h-screen flex-1 items-center justify-center px-5">
        <div className="max-w-md text-center">
          <Cable className="mx-auto h-6 w-6 text-zinc-600" />
          <h1 className="mt-3 text-lg font-semibold">Link unavailable</h1>
          <p className="mt-1 text-sm text-zinc-400">
            This share link is invalid or has been revoked.
          </p>
        </div>
      </div>
    );
  }

  const servers = resolved.server
    ? [resolved.server]
    : listServersWithCounts(resolved.hub.id).filter((server) => server.enabled);

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-12">
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950">
          <Cable className="h-4 w-4" strokeWidth={2.4} />
        </span>
        <span className="text-sm font-semibold tracking-tight text-zinc-100">
          MCPort
        </span>
        <span className="rounded border border-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
          shared
        </span>
      </div>

      <h1 className="mt-8 text-2xl font-semibold tracking-tight text-zinc-50">
        {resolved.share.label}
      </h1>
      <p className="mt-1 text-sm text-zinc-400">
        Read-only view. Credentials and server commands are never shown.
      </p>

      <div className="mt-8 grid gap-4">
        {servers.length === 0 ? (
          <p className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 text-sm text-zinc-500">
            No enabled servers are shared.
          </p>
        ) : (
          servers.map((server) => {
            const tools = listToolsForServer(server.id).filter(
              (tool) => tool.enabled,
            );
            const shareUrl = server.url ? publicUrl(server.url) : "";
            return (
              <div
                key={server.id}
                className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-zinc-100">
                    {server.name}
                  </h2>
                  <span className="rounded-full border border-zinc-700 bg-zinc-800/60 px-2 py-0.5 text-[11px] text-zinc-300">
                    {server.transport}
                  </span>
                  <span className="rounded-full border border-emerald-800/70 bg-emerald-950/50 px-2 py-0.5 text-[11px] text-emerald-300">
                    {tools.length} tools
                  </span>
                </div>
                {server.description ? (
                  <p className="mt-2 text-sm text-zinc-400">
                    {server.description}
                  </p>
                ) : null}
                {shareUrl ? (
                  <p className="mt-2 break-all font-mono text-[11px] text-zinc-500">
                    {shareUrl}
                  </p>
                ) : null}
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {tools.slice(0, 40).map((tool) => (
                    <span
                      key={tool.id}
                      className="rounded border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-[11px] text-zinc-300"
                      title={tool.description ?? undefined}
                    >
                      {tool.name}
                    </span>
                  ))}
                  {tools.length > 40 ? (
                    <span className="px-2 py-1 text-[11px] text-zinc-500">
                      +{tools.length - 40} more
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
