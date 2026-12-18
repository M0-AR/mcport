"use client";

import {
  Check,
  FlaskConical,
  Loader2,
  Play,
  RefreshCw,
  Send,
  Square,
  Wrench,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PlaygroundLogs } from "@/components/playground-logs";
import {
  Badge,
  Notice,
  btn,
  inputClass,
  labelClass,
  surfaceClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/client";
import { formatDuration } from "@/lib/format";
import type { ChatMessage, ChatUsage, LlmToolCall, LlmTurn } from "@/lib/llm";
import { PROVIDERS } from "@/lib/provider-meta";
import type { PlaygroundTool } from "@/lib/types";

export type PlaygroundServer = {
  id: string;
  name: string;
  slug: string;
  enabled: boolean;
  toolCount: number;
};

type Entry =
  | { kind: "user"; content: string; at: number }
  | {
      kind: "assistant";
      content: string;
      toolCalls: LlmToolCall[];
      usage: ChatUsage;
      at: number;
    }
  | {
      kind: "tool";
      name: string;
      content: string;
      durationMs: number;
      isError: boolean;
      at: number;
    };

type PanelTab = "servers" | "llm" | "logs";

const PANEL_TABS: Array<{ id: PanelTab; label: string }> = [
  { id: "servers", label: "Servers" },
  { id: "llm", label: "LLM" },
  { id: "logs", label: "Logs" },
];

const PRESETS = [
  { id: "precise", label: "Precise", temperature: 0.2 },
  { id: "balanced", label: "Balanced", temperature: 0.7 },
  { id: "creative", label: "Creative", temperature: 1 },
];

function turnToEntry(turn: LlmTurn): Entry {
  const at = Date.now();
  if (turn.role === "assistant") {
    return {
      kind: "assistant",
      content: turn.content,
      toolCalls: turn.toolCalls,
      usage: turn.usage,
      at,
    };
  }
  return {
    kind: "tool",
    name: turn.name,
    content: turn.content,
    durationMs: turn.durationMs,
    isError: turn.isError,
    at,
  };
}

function formatClock(value: number): string {
  return new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function modelLabel(id: string): string {
  const tail = id.split("/").pop() ?? id;
  return tail
    .replace(/-\d{8}$/, "")
    .replace(/[-_]+/g, " ")
    .replace(/\b(\d) (\d)\b/g, "$1.$2")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function ChatPlayground({
  tools,
  providers,
  servers,
  selectedServerIds,
  onToggleServer,
  onSelectAll,
  onClearServers,
}: {
  tools: PlaygroundTool[];
  providers: string[];
  servers: PlaygroundServer[];
  selectedServerIds: string[];
  onToggleServer: (id: string) => void;
  onSelectAll: () => void;
  onClearServers: () => void;
}) {
  const available = PROVIDERS.filter((provider) =>
    providers.includes(provider.id),
  );
  const [panelTab, setPanelTab] = useState<PanelTab>("servers");
  const [panelOpen, setPanelOpen] = useState(true);
  const [provider, setProvider] = useState<string>(
    () => available[0]?.id ?? "",
  );
  const [model, setModel] = useState("");
  const [models, setModels] = useState<string[]>([]);
  const [providerCounts, setProviderCounts] = useState<
    Record<string, number | null>
  >({});
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [loadingModels, setLoadingModels] = useState(available.length > 0);
  const [presetId, setPresetId] = useState("balanced");
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(2048);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const [sessionActive, setSessionActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const providerLabel =
    available.find((item) => item.id === provider)?.name ?? provider;

  const activeTools = tools.filter(
    (tool) =>
      tool.enabled &&
      tool.serverEnabled &&
      selectedServerIds.includes(tool.serverId),
  );
  const enabledToolCount = activeTools.length;
  const connectedServerCount = new Set(
    activeTools.map((tool) => tool.serverSlug),
  ).size;

  useEffect(() => {
    if (!provider) return;
    let cancelled = false;
    apiFetch<{ models: string[] }>(
      `/api/playground/models?provider=${provider}`,
    )
      .then((data) => {
        if (cancelled) return;
        setModels(data.models);
        setModel((current) => current || data.models[0] || "");
        setModelsError(null);
      })
      .catch((caught) => {
        if (cancelled) return;
        setModelsError(
          caught instanceof Error ? caught.message : "Could not load models",
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingModels(false);
      });
    return () => {
      cancelled = true;
    };
  }, [provider]);

  useEffect(() => {
    let cancelled = false;
    const ids = PROVIDERS.filter((item) => providers.includes(item.id)).map(
      (item) => item.id,
    );
    Promise.all(
      ids.map(async (id) => {
        try {
          const data = await apiFetch<{ models: string[] }>(
            `/api/playground/models?provider=${id}`,
          );
          return [id, data.models.length] as const;
        } catch {
          return [id, null] as const;
        }
      }),
    ).then((entries) => {
      if (!cancelled) setProviderCounts(Object.fromEntries(entries));
    });
    return () => {
      cancelled = true;
    };
  }, [providers]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem("mcport:playground-settings");
        if (!raw) return;
        const saved = JSON.parse(raw) as Record<string, unknown>;
        if (
          typeof saved.provider === "string" &&
          providers.includes(saved.provider)
        ) {
          setProvider(saved.provider);
        }
        if (typeof saved.model === "string") setModel(saved.model);
        if (typeof saved.presetId === "string") setPresetId(saved.presetId);
        if (typeof saved.temperature === "number") {
          setTemperature(saved.temperature);
        }
        if (typeof saved.maxTokens === "number") setMaxTokens(saved.maxTokens);
      } catch {}
    }, 0);
    return () => window.clearTimeout(timer);
  }, [providers]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      window.localStorage.setItem(
        "mcport:playground-settings",
        JSON.stringify({ provider, model, presetId, temperature, maxTokens }),
      );
    }, 300);
    return () => window.clearTimeout(timer);
  }, [provider, model, presetId, temperature, maxTokens]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [entries, running]);

  function chooseProvider(id: string) {
    if (!id || id === provider) return;
    setProvider(id);
    setLoadingModels(true);
    setModels([]);
    setModel("");
    setModelsError(null);
  }

  function choosePreset(value: string) {
    setPresetId(value);
    const preset = PRESETS.find((item) => item.id === value);
    if (preset) setTemperature(preset.temperature);
  }

  async function loadModels() {
    if (!provider) return;
    setLoadingModels(true);
    setModelsError(null);
    try {
      const data = await apiFetch<{ models: string[] }>(
        `/api/playground/models?provider=${provider}`,
      );
      setModels(data.models);
      if (!model && data.models.length > 0) setModel(data.models[0]);
    } catch (caught) {
      setModelsError(
        caught instanceof Error ? caught.message : "Could not load models",
      );
    } finally {
      setLoadingModels(false);
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  function clear() {
    setEntries([]);
    setHistory([]);
    setError(null);
  }

  function startSession() {
    if (loadingModels || !provider || !model) return;
    setError(null);
    setSessionActive(true);
  }

  function stopSession() {
    abortRef.current?.abort();
    setEntries([]);
    setHistory([]);
    setInput("");
    setError(null);
    setSessionActive(false);
  }

  async function send() {
    const text = input.trim();
    if (!text || running || !provider || !model || !sessionActive) return;

    const nextHistory: ChatMessage[] = [
      ...history,
      { role: "user", content: text },
    ];
    setHistory(nextHistory);
    setEntries((current) => [
      ...current,
      { kind: "user", content: text, at: Date.now() },
    ]);
    setInput("");
    setError(null);
    setRunning(true);

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const data = await apiFetch<{ turns: LlmTurn[]; usage: ChatUsage }>(
        "/api/playground/chat",
        {
          method: "POST",
          signal: controller.signal,
          body: JSON.stringify({
            provider,
            model,
            messages: nextHistory,
            temperature,
            maxTokens,
            serverIds: selectedServerIds,
          }),
        },
      );
      setEntries((current) => [
        ...current,
        ...data.turns.map(turnToEntry),
      ]);
      const reply = data.turns
        .filter((turn) => turn.role === "assistant")
        .map((turn) => (turn.role === "assistant" ? turn.content : ""))
        .filter(Boolean)
        .join("\n\n");
      if (reply) {
        setHistory((current) => [
          ...current,
          { role: "assistant", content: reply },
        ]);
      }
    } catch (caught) {
      if (controller.signal.aborted) {
        setError("Stopped.");
      } else {
        setError(
          caught instanceof Error ? caught.message : "Chat request failed",
        );
      }
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  }

  return (
    <div
      className={
        panelOpen
          ? "flex flex-col gap-6 lg:h-[calc(100vh-5rem)] lg:flex-row"
          : "flex flex-col gap-6 lg:h-[calc(100vh-5rem)]"
      }
    >
      {panelOpen ? (
        <aside
          className={`${surfaceClass} flex min-h-0 flex-col overflow-hidden p-4 lg:w-80 lg:shrink-0`}
        >
          <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Configuration
              </h2>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Configure your MCP playground session
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              aria-label="Close configuration"
              className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        <div className="mb-4 grid shrink-0 grid-cols-3 gap-1 rounded-lg border border-zinc-800 bg-zinc-950/60 p-1">
          {PANEL_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPanelTab(item.id)}
              className={
                panelTab === item.id
                  ? "rounded-md bg-zinc-800 px-2 py-1.5 text-xs font-medium text-zinc-100"
                  : "rounded-md px-2 py-1.5 text-xs font-medium text-zinc-500 transition hover:text-zinc-200"
              }
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {panelTab === "servers" ? (
          <div>
            <p className="text-xs leading-relaxed text-zinc-500">
              Only tools from selected servers are offered to the model in this
              session.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={onSelectAll}
                className="rounded-md border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-700"
              >
                Select all
              </button>
              <button
                type="button"
                onClick={onClearServers}
                className="rounded-md border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-700"
              >
                Clear
              </button>
            </div>

            {servers.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">
                No servers are registered for this hub yet.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-zinc-800/70 rounded-lg border border-zinc-800">
                {servers.map((server) => (
                  <label
                    key={server.id}
                    className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={selectedServerIds.includes(server.id)}
                        onChange={() => onToggleServer(server.id)}
                        disabled={!server.enabled}
                        className="h-4 w-4 accent-emerald-500"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm text-zinc-200">
                          {server.name}
                        </p>
                        <p className="truncate font-mono text-[10px] text-zinc-500">
                          {server.slug}__ · {server.toolCount} enabled tools
                        </p>
                      </div>
                    </div>
                    {server.enabled ? (
                      <Badge tone="emerald">Active</Badge>
                    ) : (
                      <Badge tone="amber">Disabled</Badge>
                    )}
                  </label>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {panelTab === "llm" ? (
          available.length === 0 ? (
            <div>
              <Notice tone="amber">
                No AI provider keys are saved for this hub yet. Add an
                Anthropic, OpenAI, or Google key to chat with your tools.
              </Notice>
              <Link href="/providers" className={`${btn.primary} w-full`}>
                Add a provider key
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium uppercase tracking-wide text-zinc-400">
                    Provider
                  </span>
                  <span className="flex items-center gap-1 text-[10px] text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    Auto-saved
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {available.map((item) => {
                    const selected = provider === item.id;
                    const count =
                      providerCounts[item.id] ??
                      (selected && models.length > 0 ? models.length : null);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => chooseProvider(item.id)}
                        className={
                          selected
                            ? "relative rounded-lg border border-emerald-500/50 bg-emerald-500/10 p-2 text-center"
                            : "relative rounded-lg border border-zinc-800 bg-zinc-950/50 p-2 text-center transition hover:border-zinc-700"
                        }
                      >
                        {selected ? (
                          <Check className="absolute top-1.5 right-1.5 h-3 w-3 text-emerald-300" />
                        ) : null}
                        <span className="mx-auto flex h-8 w-8 items-center justify-center rounded-full border border-zinc-700 bg-zinc-900 text-[11px] font-semibold text-zinc-300">
                          {item.name.slice(0, 1)}
                        </span>
                        <span className="mt-1.5 block truncate text-[11px] font-medium text-zinc-100">
                          {item.name}
                        </span>
                        <span className="mt-0.5 block text-[10px] text-zinc-500">
                          {count === null
                            ? "No models"
                            : typeof count === "number"
                              ? `${count} models`
                              : "…"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="block text-xs font-medium uppercase tracking-wide text-zinc-400">
                    Selected model
                  </span>
                  <div className="flex items-center gap-2">
                    <Badge tone="emerald">{providerLabel}</Badge>
                    <button
                      type="button"
                      onClick={() => void loadModels()}
                      disabled={loadingModels || running}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200 disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${loadingModels ? "animate-spin" : ""}`}
                      />
                      Refresh
                    </button>
                  </div>
                </div>
                {loadingModels ? (
                  <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950/50 p-3 text-xs text-zinc-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Loading models
                  </div>
                ) : models.length > 0 ? (
                  <div className="grid max-h-56 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                    {models.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setModel(item)}
                        className={
                          model === item
                            ? "rounded-lg border border-emerald-500/50 bg-emerald-500/10 p-2 text-left"
                            : "rounded-lg border border-zinc-800 bg-zinc-950/50 p-2 text-left transition hover:border-zinc-700"
                        }
                      >
                        <span className="block truncate text-[11px] font-medium text-zinc-100">
                          {modelLabel(item)}
                        </span>
                        <span className="mt-0.5 block truncate font-mono text-[10px] text-zinc-500">
                          {item}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg border border-zinc-800 bg-zinc-950/50 p-3 text-xs text-zinc-500">
                    No models returned. Type a model ID below.
                  </p>
                )}
                {modelsError ? (
                  <p className="mt-1 text-[11px] text-amber-300">
                    {modelsError}
                  </p>
                ) : null}
                <label
                  htmlFor="chat-model"
                  className="mt-3 block text-[10px] font-medium uppercase tracking-wide text-zinc-500"
                >
                  Custom model ID
                </label>
                <input
                  id="chat-model"
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                  placeholder="model-id"
                  className={`${inputClass} mt-1 font-mono text-xs`}
                />
              </div>

              <div>
                <span className={labelClass}>Behavior</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => choosePreset(preset.id)}
                      className={
                        presetId === preset.id
                          ? "rounded-md border border-emerald-500/50 bg-emerald-500/10 px-2 py-1.5 text-xs font-medium text-emerald-300"
                          : "rounded-md border border-zinc-800 bg-zinc-950/50 px-2 py-1.5 text-xs text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
                      }
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="chat-temperature"
                    className="text-xs font-medium uppercase tracking-wide text-zinc-400"
                  >
                    Temperature
                  </label>
                  <span className="font-mono text-xs text-zinc-300">
                    {temperature.toFixed(1)}
                  </span>
                </div>
                <input
                  id="chat-temperature"
                  type="range"
                  min="0"
                  max="2"
                  step="0.1"
                  value={temperature}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    setPresetId("custom");
                    setTemperature(Number.isFinite(value) ? value : 0);
                  }}
                  className="mt-2 w-full accent-emerald-500"
                />
                <div className="flex justify-between text-[10px] text-zinc-600">
                  <span>Precise</span>
                  <span>Creative</span>
                </div>
              </div>

              <div>
                <label htmlFor="chat-max-tokens" className={labelClass}>
                  Max Tokens
                </label>
                <input
                  id="chat-max-tokens"
                  type="number"
                  min="256"
                  max="8192"
                  step="64"
                  value={maxTokens}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    setMaxTokens(Number.isFinite(value) ? value : 2048);
                  }}
                  className={inputClass}
                />
              </div>

              <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-xs text-zinc-500">
                {enabledToolCount} enabled{" "}
                {enabledToolCount === 1 ? "tool" : "tools"} available to the
                model across {connectedServerCount}{" "}
                {connectedServerCount === 1 ? "server" : "servers"}.
              </div>
            </div>
          )
        ) : null}

        {panelTab === "logs" ? <PlaygroundLogs /> : null}
        </div>
        </aside>
      ) : null}

      {available.length === 0 ? (
        <div className={`${surfaceClass} flex min-h-[540px] flex-1 flex-col items-center justify-center p-8 text-center`}>
          <FlaskConical className="h-6 w-6 text-zinc-600" />
          <p className="mt-3 text-sm font-medium text-zinc-300">
            Add a provider key to start chatting
          </p>
          <p className="mt-1 max-w-sm text-xs text-zinc-500">
            The Playground uses Anthropic, OpenAI, or Google models with your
            selected MCP servers.
          </p>
          <Link href="/providers" className={`${btn.primary} mt-4`}>
            Add a provider key
          </Link>
        </div>
      ) : (
        <div
          className={`${surfaceClass} flex min-h-[540px] min-w-0 flex-1 flex-col overflow-hidden`}
        >
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={
                  sessionActive
                    ? "h-2 w-2 rounded-full bg-emerald-400"
                    : "h-2 w-2 rounded-full bg-zinc-600"
                }
              />
              <span className="font-medium text-zinc-200">{providerLabel}</span>
              <span className="font-mono text-[11px] text-zinc-500">
                {model || "No model"}
              </span>
              <Badge tone="zinc">temp {temperature}</Badge>
              <Badge tone="zinc">max {maxTokens}</Badge>
              <span className="text-zinc-500">
                · {connectedServerCount} MCP{" "}
                {connectedServerCount === 1 ? "server" : "servers"} connected
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!panelOpen ? (
                <button
                  type="button"
                  onClick={() => setPanelOpen(true)}
                  className={btn.secondary}
                >
                  Configuration
                </button>
              ) : null}
              {sessionActive ? (
                <>
                  <label className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                    Switch Model
                    <select
                      value={model}
                      onChange={(event) => setModel(event.target.value)}
                      disabled={models.length === 0}
                      className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200 outline-none focus:border-emerald-500/60 disabled:opacity-60"
                    >
                      {models.length === 0 ? (
                        <option value={model}>{model || "No models"}</option>
                      ) : null}
                      {models.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                      {models.length > 0 && model && !models.includes(model) ? (
                        <option value={model}>{model}</option>
                      ) : null}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={stopSession}
                    className={btn.danger}
                  >
                    <Square className="h-3.5 w-3.5" />
                    Stop
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={startSession}
                  disabled={loadingModels || !model}
                  className={btn.primary}
                >
                  {loadingModels ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                  Start session
                </button>
              )}
            </div>
          </div>

          <div
            ref={scrollRef}
            className="min-h-[260px] flex-1 space-y-4 overflow-y-auto p-4"
          >
            {entries.length === 0 ? (
              <div className="flex min-h-[300px] flex-col items-center justify-center px-6 text-center">
                <FlaskConical className="h-6 w-6 text-zinc-600" />
                <p className="mt-3 text-sm font-medium text-zinc-300">
                  Chat with your MCP tools
                </p>
                <p className="mt-1 max-w-sm text-xs text-zinc-500">
                  Start a session, then ask a question. When the model calls a
                  tool, MCPort runs it through this hub and feeds the result
                  back to the model.
                </p>
                {sessionActive ? null : (
                  <button
                    type="button"
                    onClick={startSession}
                    disabled={loadingModels || !model}
                    className={`${btn.primary} mt-4`}
                  >
                    <Play className="h-4 w-4" />
                    Start session
                  </button>
                )}
              </div>
            ) : (
              entries.map((entry, index) => {
                if (entry.kind === "user") {
                  return (
                    <div key={index} className="flex flex-col items-end gap-1">
                      <div className="max-w-[85%] rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm whitespace-pre-wrap text-zinc-100">
                        {entry.content}
                      </div>
                      <span className="text-[10px] text-zinc-600">
                        {formatClock(entry.at)}
                      </span>
                    </div>
                  );
                }
                if (entry.kind === "assistant") {
                  return (
                    <div key={index} className="space-y-2">
                      <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                        <span className="font-medium text-zinc-300">
                          {providerLabel}
                        </span>
                        <span>{formatClock(entry.at)}</span>
                      </div>
                      {entry.content ? (
                        <div className="text-sm whitespace-pre-wrap text-zinc-200">
                          {entry.content}
                        </div>
                      ) : null}
                      {entry.toolCalls.map((call, callIndex) => (
                        <div
                          key={`${call.id}-${callIndex}`}
                          className="rounded-lg border border-sky-900/60 bg-sky-950/20 p-3"
                        >
                          <div className="flex items-center gap-2 text-[11px] uppercase tracking-wide text-sky-300">
                            <Wrench className="h-3 w-3" />
                            Tool call
                          </div>
                          <p className="mt-1 font-mono text-xs break-all text-zinc-200">
                            {call.name}
                          </p>
                          <pre className="mt-1 max-h-40 overflow-auto font-mono text-[11px] text-zinc-400">
                            {JSON.stringify(call.arguments, null, 2)}
                          </pre>
                        </div>
                      ))}
                      <p className="text-[11px] text-zinc-600">
                        in {entry.usage.input} · out {entry.usage.output} tokens
                      </p>
                      <details className="text-[11px] text-zinc-500">
                        <summary className="cursor-pointer hover:text-zinc-300">
                          Debug Info
                        </summary>
                        <pre className="mt-1 max-h-48 overflow-auto rounded-lg border border-zinc-800 bg-zinc-950/60 p-2 font-mono text-[10px] text-zinc-400">
                          {JSON.stringify(
                            {
                              usage: entry.usage,
                              toolCalls: entry.toolCalls,
                            },
                            null,
                            2,
                          )}
                        </pre>
                      </details>
                    </div>
                  );
                }
                return (
                  <div
                    key={index}
                    className={
                      entry.isError
                        ? "rounded-lg border border-red-900/60 bg-red-950/20 p-3"
                        : "rounded-lg border border-zinc-800 bg-zinc-950/50 p-3"
                    }
                  >
                    <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-wide text-zinc-400">
                      <Wrench className="h-3 w-3" />
                      Tool response
                      <span className="font-mono normal-case text-zinc-300">
                        {entry.name}
                      </span>
                      <span>· {formatDuration(entry.durationMs)}</span>
                      {entry.isError ? <Badge tone="red">error</Badge> : null}
                      <span className="ml-auto normal-case text-zinc-600">
                        {formatClock(entry.at)}
                      </span>
                    </div>
                    <pre className="mt-1 max-h-56 overflow-auto font-mono text-[11px] whitespace-pre-wrap text-zinc-300">
                      {entry.content}
                    </pre>
                  </div>
                );
              })
            )}
            {running ? (
              <p className="flex items-center gap-2 text-xs text-zinc-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {providerLabel} is thinking…
              </p>
            ) : null}
          </div>

          {error ? (
            <div className="px-4 py-2">
              <Notice tone="red">{error}</Notice>
            </div>
          ) : null}

          <div className="shrink-0 border-t border-zinc-800 p-3">
            <textarea
              rows={3}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send();
                }
              }}
              placeholder={
                sessionActive
                  ? "Ask the model something..."
                  : "Start a session to chat."
              }
              disabled={!sessionActive}
              className={inputClass}
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-zinc-600">
                Shift + Enter for a new line. Requests use your saved{" "}
                {providerLabel} key.
              </p>
              <div className="flex gap-2">
                {entries.length > 0 ? (
                  <button
                    type="button"
                    onClick={clear}
                    disabled={running}
                    className={btn.secondary}
                  >
                    Clear
                  </button>
                ) : null}
                {running ? (
                  <button type="button" onClick={stop} className={btn.danger}>
                    <Square className="h-3.5 w-3.5" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void send()}
                    disabled={!sessionActive || !model || !input.trim()}
                    className={btn.primary}
                  >
                    <Send className="h-4 w-4" />
                    Send
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
