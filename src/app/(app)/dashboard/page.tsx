import {
  AlertTriangle,
  ArrowRight,
  Check,
  KeyRound,
  Server,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import {
  Badge,
  PageHeader,
  btn,
  surfaceClass,
} from "@/components/ui";
import { listToolBindings } from "@/lib/gateway";
import { accessibleServerIds, isHubManager } from "@/lib/access";
import { getActiveHub, getHubRole } from "@/lib/hubs";
import { listApiKeys } from "@/lib/keys";
import { listLogs } from "@/lib/logs";
import { requireUser } from "@/lib/session";
import { listServersWithCounts } from "@/lib/servers";
import {
  formatDateTime,
  formatDuration,
  truncateText,
} from "@/lib/format";

export const dynamic = "force-dynamic";

function levelTone(level: string): "red" | "amber" | "zinc" {
  if (level === "error") return "red";
  if (level === "warn") return "amber";
  return "zinc";
}

export default async function DashboardPage() {
  const user = await requireUser();
  const hub = await getActiveHub(user.id);

  const allowed = accessibleServerIds(user.id, hub);
  const manager = isHubManager(getHubRole(user.id, hub));
  const servers = listServersWithCounts(hub.id).filter(
    (server) => allowed === null || allowed.has(server.id),
  );
  const bindings = listToolBindings(hub.id).filter(
    ({ server }) => allowed === null || allowed.has(server.id),
  );
  const keys = listApiKeys(hub.id, manager ? undefined : user.id);
  const logs = listLogs(hub.id, { limit: 8, serverIds: allowed });

  const enabledServers = servers.filter((server) => server.enabled).length;
  const enabledTools = bindings.filter(
    ({ server, tool }) => server.enabled && tool.enabled,
  ).length;
  const changedTools = bindings.filter(({ tool }) => tool.changed).length;
  const activeKeys = keys.filter((key) => !key.revokedAt).length;

  const stats = [
    {
      label: "Servers",
      value: `${enabledServers} / ${servers.length}`,
      hint: "enabled / total",
      icon: Server,
      href: "/servers",
    },
    {
      label: "Tools exposed",
      value: `${enabledTools}`,
      hint: `${bindings.length} discovered`,
      icon: Wrench,
      href: "/servers",
    },
    {
      label: "Active API keys",
      value: `${activeKeys}`,
      hint: activeKeys ? "ready for clients" : "create one to connect",
      icon: KeyRound,
      href: "/keys",
    },
    {
      label: "Tools flagged",
      value: `${changedTools}`,
      hint: changedTools ? "schema or description changed" : "nothing to review",
      icon: AlertTriangle,
      href: "/servers",
    },
  ];

  const steps = [
    {
      done: servers.length > 0,
      title: "Add an MCP server",
      body: "Register a stdio command or a remote HTTP endpoint.",
      href: "/servers",
      cta: "Manage servers",
    },
    {
      done: keys.length > 0,
      title: "Create an API key",
      body: "Clients authenticate to your gateway with a bearer key.",
      href: "/keys",
      cta: "Manage keys",
    },
    {
      done: enabledTools > 0,
      title: "Connect a client",
      body: "Copy a config snippet for Claude Code, Cursor, or the SDK.",
      href: "/setup",
      cta: "Open setup guide",
    },
  ];

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={`Signed in as ${user.email}. Your hub "${hub.name}" keeps everything on this machine.`}
        actions={
          <Link href="/servers" className={btn.primary}>
            Add a server
            <ArrowRight className="h-4 w-4" />
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link
              key={stat.label}
              href={stat.href}
              className={`${surfaceClass} group p-5 transition hover:border-zinc-700`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                  {stat.label}
                </span>
                <Icon className="h-4 w-4 text-zinc-500 transition group-hover:text-emerald-400" />
              </div>
              <div className="mt-3 text-2xl font-semibold tracking-tight text-zinc-50">
                {stat.value}
              </div>
              <div className="mt-1 text-xs text-zinc-500">{stat.hint}</div>
            </Link>
          );
        })}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <div className={`${surfaceClass} overflow-hidden`}>
          <div className="flex items-center justify-between border-b border-zinc-800/80 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-zinc-100">
              Recent activity
            </h2>
            <Link
              href="/logs"
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
            >
              View all logs
            </Link>
          </div>
          {logs.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-zinc-500">
              No activity yet. Add a server or connect a client and events will
              show up here.
            </div>
          ) : (
            <ul className="divide-y divide-zinc-800/70">
              {logs.map((log) => (
                <li key={log.id} className="px-5 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={levelTone(log.level)}>{log.level}</Badge>
                    <Badge tone="sky">{log.source}</Badge>
                    <span className="font-mono text-xs text-zinc-300">
                      {log.event}
                    </span>
                    {log.durationMs !== null ? (
                      <span className="font-mono text-[11px] text-zinc-500">
                        {formatDuration(log.durationMs)}
                      </span>
                    ) : null}
                    <span className="ml-auto text-[11px] text-zinc-500">
                      {formatDateTime(log.createdAt)}
                    </span>
                  </div>
                  {log.message ? (
                    <p
                      className="mt-1 text-xs text-zinc-400"
                      title={log.message}
                    >
                      {log.toolName ? (
                        <span className="font-mono text-zinc-300">
                          {log.toolName}
                        </span>
                      ) : null}
                      {log.toolName ? " — " : null}
                      {truncateText(log.message, 160)}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={`${surfaceClass} overflow-hidden`}>
          <div className="border-b border-zinc-800/80 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-zinc-100">Quick start</h2>
          </div>
          <ul className="divide-y divide-zinc-800/70">
            {steps.map((step) => (
              <li key={step.title} className="flex gap-3 px-5 py-4">
                <span
                  className={
                    step.done
                      ? "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400"
                      : "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-zinc-700 text-[10px] text-zinc-500"
                  }
                >
                  {step.done ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-zinc-600" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-zinc-100">
                    {step.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
                    {step.body}
                  </p>
                  <Link
                    href={step.href}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300"
                  >
                    {step.cta}
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
