import clsx from "clsx";
import type { ReactNode } from "react";
import { CopyButton } from "./copy-button";

export const inputClass =
  "w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-base sm:text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60";

export const labelClass =
  "mb-1.5 block text-xs font-medium uppercase tracking-wide text-zinc-400";

export const surfaceClass =
  "rounded-xl border border-zinc-800/80 bg-zinc-900/50";

export const btn = {
  primary:
    "inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-3.5 py-2 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-emerald-800 disabled:text-zinc-100",
  secondary:
    "inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-sm font-medium text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50",
  danger:
    "inline-flex items-center justify-center gap-2 rounded-lg border border-red-900/70 bg-red-950/40 px-3.5 py-2 text-sm font-medium text-red-300 transition hover:border-red-800 hover:bg-red-950/70 disabled:cursor-not-allowed disabled:opacity-50",
  ghost:
    "inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-50",
};

const badgeTones: Record<string, string> = {
  zinc: "border-zinc-700/80 bg-zinc-800/60 text-zinc-300",
  emerald: "border-emerald-800/70 bg-emerald-950/50 text-emerald-300",
  amber: "border-amber-800/70 bg-amber-950/40 text-amber-300",
  red: "border-red-900/70 bg-red-950/50 text-red-300",
  sky: "border-sky-800/70 bg-sky-950/50 text-sky-300",
};

export function Badge({
  tone = "zinc",
  children,
  className,
}: {
  tone?: keyof typeof badgeTones;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  badge,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {badge ? <div className="mb-2">{badge}</div> : null}
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div
      className={clsx(
        surfaceClass,
        "flex flex-col items-center justify-center px-6 py-12 text-center",
      )}
    >
      <p className="text-sm font-medium text-zinc-200">{title}</p>
      {description ? (
        <p className="mt-1 max-w-md text-sm text-zinc-500">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Notice({
  tone = "emerald",
  children,
}: {
  tone?: "emerald" | "amber" | "red";
  children: ReactNode;
}) {
  const tones = {
    emerald: "border-emerald-800/70 bg-emerald-950/40 text-emerald-200",
    amber: "border-amber-800/70 bg-amber-950/40 text-amber-200",
    red: "border-red-900/70 bg-red-950/40 text-red-200",
  };
  return (
    <div
      className={clsx(
        "mb-5 rounded-lg border px-4 py-3 text-sm",
        tones[tone],
      )}
    >
      {children}
    </div>
  );
}

export function CodeBlock({
  code,
  label,
}: {
  code: string;
  label?: string;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950">
      <div className="flex items-center justify-between gap-2 border-b border-zinc-800/80 bg-zinc-900/60 px-3 py-1.5">
        <span className="font-mono text-[11px] text-zinc-500">
          {label ?? "shell"}
        </span>
        <CopyButton text={code} />
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-zinc-300">
        <code>{code}</code>
      </pre>
    </div>
  );
}
