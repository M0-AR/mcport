"use client";

import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Check,
  Play,
  Server,
  Wrench,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, btn, surfaceClass } from "@/components/ui";

const STEPS = [
  {
    icon: Server,
    title: "Add and test MCP servers",
    body: "Register a remote endpoint or a local command. MCPort discovers every tool before anything reaches your clients.",
    points: [
      "Remote Streamable HTTP and local STDIO",
      "OAuth, headers, and environment variables",
      "Tool discovery with upstream drift checks",
    ],
  },
  {
    icon: Wrench,
    title: "Control every tool",
    body: "Review schemas and choose exactly which tools stay exposed through the gateway. Disable one without deleting its cache.",
    points: [
      "Per-server and per-tool switches",
      "Namespaced tools such as github__search_issues",
      "Cached schemas for fast client startup",
    ],
  },
  {
    icon: Activity,
    title: "Monitor real usage",
    body: "Test tools in the Playground, then follow every gateway call, discovery run, and key event in the logs.",
    points: [
      "Playground with real models",
      "Gateway call history and errors",
      "Hub-scoped keys and read-only shares",
    ],
  },
];

export function DemoPlayer() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const current = STEPS[step];
  const Icon = current.icon;

  return (
    <>
      <div className={`${surfaceClass} relative overflow-hidden`}>
        <div className="flex items-center justify-between gap-3 border-b border-zinc-800/80 px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-red-500/70" />
            <span className="h-2 w-2 rounded-full bg-amber-500/70" />
            <span className="h-2 w-2 rounded-full bg-emerald-500/70" />
          </div>
          <span className="font-mono text-[10px] text-zinc-500">
            mcport / servers
          </span>
          <Badge tone="emerald">Live demo</Badge>
        </div>
        <div className="grid gap-4 p-4 sm:grid-cols-[120px_1fr] sm:p-5">
          <div className="hidden space-y-1.5 sm:block">
            {[
              "Dashboard",
              "MCP Servers",
              "Catalog",
              "Playground",
              "API Keys",
              "Logs",
            ].map((item, index) => (
              <div
                key={item}
                className={`rounded-md px-2 py-1.5 text-[11px] ${
                  index === 1
                    ? "bg-emerald-500/10 text-emerald-300"
                    : "text-zinc-500"
                }`}
              >
                {item}
              </div>
            ))}
          </div>
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-zinc-100">
                  MCP Server Management
                </p>
                <p className="mt-0.5 text-[10px] text-zinc-500">
                  Discover, enable, and monitor upstream tools
                </p>
              </div>
              <span className="rounded-md bg-emerald-500 px-2 py-1 text-[10px] font-medium text-zinc-950">
                Add server
              </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[
                { label: "Servers", value: "3" },
                { label: "Tools", value: "38" },
                { label: "Calls", value: "2.4k" },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-2"
                >
                  <p className="text-sm font-semibold text-zinc-100">
                    {stat.value}
                  </p>
                  <p className="text-[9px] uppercase tracking-wide text-zinc-500">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-3 space-y-2">
              {[
                { name: "GitHub", meta: "Streamable HTTP · 18 tools" },
                { name: "Playwright", meta: "STDIO · 12 tools" },
                { name: "Slack", meta: "Streamable HTTP · 8 tools" },
              ].map((server) => (
                <div
                  key={server.name}
                  className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-emerald-300">
                      <Server className="h-3 w-3" />
                    </span>
                    <div>
                      <p className="text-[11px] font-medium text-zinc-200">
                        {server.name}
                      </p>
                      <p className="text-[9px] text-zinc-500">{server.meta}</p>
                    </div>
                  </div>
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                </div>
              ))}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Play the MCPort walkthrough"
          className="absolute inset-0 flex items-center justify-center bg-zinc-950/35 transition hover:bg-zinc-950/20"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-zinc-950 shadow-2xl shadow-emerald-500/30 transition hover:scale-105">
            <Play className="ml-0.5 h-7 w-7 fill-current" />
          </span>
        </button>
      </div>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="demo-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-2xl overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-zinc-800 px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-zinc-500">
                    Part {step + 1} of {STEPS.length}
                  </p>
                  <h2
                    id="demo-title"
                    className="text-base font-semibold text-zinc-100"
                  >
                    {current.title}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close walkthrough"
                className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-6 p-5 sm:grid-cols-[1fr_220px]">
              <div>
                <p className="text-sm leading-relaxed text-zinc-400">
                  {current.body}
                </p>
                <ul className="mt-4 space-y-2">
                  {current.points.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2 text-sm text-zinc-300"
                    >
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
                {step === 0 ? (
                  <div className="space-y-2">
                    {["GitHub", "Playwright", "Slack"].map((name) => (
                      <div
                        key={name}
                        className="flex items-center justify-between gap-2 rounded-md border border-zinc-800 bg-zinc-950/60 px-2 py-1.5"
                      >
                        <span className="text-[10px] text-zinc-300">{name}</span>
                        <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] text-emerald-300">
                          Connected
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}
                {step === 1 ? (
                  <div className="space-y-2">
                    {["search_issues", "create_pr", "list_channels"].map(
                      (name, index) => (
                        <div
                          key={name}
                          className="flex items-center justify-between gap-2 rounded-md border border-zinc-800 bg-zinc-950/60 px-2 py-1.5"
                        >
                          <span className="truncate font-mono text-[9px] text-zinc-400">
                            {name}
                          </span>
                          <span
                            className={`relative inline-flex h-3.5 w-6 items-center rounded-full ${
                              index === 1 ? "bg-zinc-700" : "bg-emerald-500"
                            }`}
                          >
                            <span
                              className={`inline-block h-2.5 w-2.5 rounded-full bg-white ${
                                index === 1
                                  ? "translate-x-0.5"
                                  : "translate-x-[12px]"
                              }`}
                            />
                          </span>
                        </div>
                      ),
                    )}
                  </div>
                ) : null}
                {step === 2 ? (
                  <div className="space-y-2 font-mono text-[9px]">
                    {[
                      "POST /api/mcp 200",
                      "tools/call github__search_issues",
                      "tools/list 38 tools",
                      "POST /api/mcp 200",
                      "discover playwright ok",
                    ].map((line) => (
                      <p
                        key={line}
                        className="truncate rounded border border-zinc-800 bg-zinc-950/60 px-2 py-1 text-zinc-400"
                      >
                        {line}
                      </p>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 px-5 py-4">
              <div className="flex items-center gap-1.5">
                {STEPS.map((item, index) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => setStep(index)}
                    aria-label={`Go to part ${index + 1}`}
                    aria-current={index === step}
                    className={`h-1.5 rounded-full transition-all ${
                      index === step
                        ? "w-6 bg-emerald-400"
                        : "w-1.5 bg-zinc-700 hover:bg-zinc-600"
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep((value) => Math.max(0, value - 1))}
                  disabled={step === 0}
                  className={btn.secondary}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </button>
                {step < STEPS.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setStep((value) => Math.min(STEPS.length - 1, value + 1))
                    }
                    className={btn.primary}
                  >
                    Next
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <Link href="/documentation" className={btn.primary}>
                    Read quickstart
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
