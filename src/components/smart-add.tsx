"use client";

import { Loader2, ScanSearch, Wand2, X } from "lucide-react";
import { useState } from "react";
import {
  Badge,
  Notice,
  btn,
  inputClass,
  surfaceClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/client";
import type { TransportKind } from "@/lib/types";

type DetectedServer = {
  name: string;
  transport: TransportKind;
  command: string;
  args: string[];
  url: string;
  env: Record<string, string>;
  headers: Record<string, string>;
};

const EXAMPLE = JSON.stringify(
  {
    mcpServers: {
      filesystem: {
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-filesystem", "/tmp"],
      },
      remote: {
        url: "https://example.com/mcp",
        headers: { Authorization: "Bearer YOUR_TOKEN" },
      },
    },
  },
  null,
  2,
);

function tokenize(input: string): string[] {
  const matches = input.match(/"[^"]*"|'[^']*'|[^\s]+/g) ?? [];
  return matches.map((token) => token.replace(/^["']|["']$/g, ""));
}

function packageName(token: string): string {
  const parts = token.split("/").filter(Boolean);
  const last = parts[parts.length - 1] ?? token;
  return last.replace(/^server[-_]/, "") || "server";
}

function deriveName(command: string, args: string[]): string {
  const packageArg = args.find(
    (arg) =>
      !arg.startsWith("-") && (arg.startsWith("@") || arg.includes("/")),
  );
  if (packageArg) return packageName(packageArg);
  const base = command.split("/").pop() ?? command;
  return base.replace(/\.(exe|cmd|js|mjs|cjs)$/i, "") || "server";
}

function stringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object") return {};
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "string" || typeof entry === "number") {
      out[key] = String(entry);
    }
  }
  return out;
}

function configToServer(
  name: string,
  config: Record<string, unknown>,
): DetectedServer | null {
  const url = typeof config.url === "string" ? config.url : "";
  if (url) {
    return {
      name: name || "remote",
      transport: "http",
      command: "",
      args: [],
      url,
      env: {},
      headers: stringRecord(config.headers),
    };
  }
  const command = typeof config.command === "string" ? config.command : "";
  if (!command) return null;
  const args = Array.isArray(config.args)
    ? config.args.map(String)
    : typeof config.args === "string"
      ? tokenize(config.args)
      : [];
  return {
    name: name || deriveName(command, args),
    transport: "stdio",
    command,
    args,
    url: "",
    env: stringRecord(config.env),
    headers: {},
  };
}

function detect(input: string): DetectedServer[] {
  const text = input.trim();
  if (!text) throw new Error("Paste a JSON config or a command first");

  if (text.startsWith("{")) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new Error("That JSON could not be parsed");
    }

    const out: DetectedServer[] = [];
    const mcpServers = parsed.mcpServers;
    if (mcpServers && typeof mcpServers === "object") {
      for (const [name, config] of Object.entries(
        mcpServers as Record<string, unknown>,
      )) {
        if (config && typeof config === "object") {
          const server = configToServer(
            name,
            config as Record<string, unknown>,
          );
          if (server) out.push(server);
        }
      }
      if (out.length === 0) {
        throw new Error("No runnable servers found under mcpServers");
      }
      return out;
    }

    const direct = configToServer(
      typeof parsed.name === "string" ? parsed.name : "",
      parsed,
    );
    if (direct) return [direct];

    for (const [name, config] of Object.entries(parsed)) {
      if (config && typeof config === "object") {
        const server = configToServer(name, config as Record<string, unknown>);
        if (server) out.push(server);
      }
    }
    if (out.length === 0) throw new Error("No command or url found in JSON");
    return out;
  }

  const tokens = tokenize(text);
  const [command, ...args] = tokens;
  if (!command) throw new Error("Could not read the command");
  return [
    {
      name: deriveName(command, args),
      transport: "stdio",
      command,
      args,
      url: "",
      env: {},
      headers: {},
    },
  ];
}

function targetSummary(server: DetectedServer): string {
  if (server.transport === "http") return server.url;
  return [server.command, ...server.args].join(" ");
}

export function SmartAdd({
  onCancel,
  onAdded,
}: {
  onCancel: () => void;
  onAdded: (result: { added: number; failed: string[] }) => void;
}) {
  const [input, setInput] = useState("");
  const [detected, setDetected] = useState<DetectedServer[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [adding, setAdding] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResults, setTestResults] = useState<
    Record<number, { ok: boolean; tools: number; error?: string }>
  >({});
  const [error, setError] = useState<string | null>(null);

  function runDetect() {
    setError(null);
    try {
      const found = detect(input);
      setDetected(found);
      setSelected(new Set(found.map((_, index) => index)));
      setTestResults({});
    } catch (caught) {
      setDetected(null);
      setSelected(new Set());
      setError(caught instanceof Error ? caught.message : "Could not detect");
    }
  }

  function toggle(index: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  async function testSelected() {
    if (!detected || selected.size === 0) return;
    setTesting(true);
    setError(null);
    const results: Record<
      number,
      { ok: boolean; tools: number; error?: string }
    > = {};
    for (const index of [...selected].sort((a, b) => a - b)) {
      const server = detected[index];
      try {
        results[index] = await apiFetch<{
          ok: boolean;
          tools: number;
          error?: string;
        }>(
          "/api/servers/test",
          {
            method: "POST",
            body: JSON.stringify({
              transport: server.transport,
              command: server.command,
              args: server.args,
              url: server.url,
              env: server.env,
              headers: server.headers,
            }),
          },
        );
      } catch (caught) {
        results[index] = {
          ok: false,
          tools: 0,
          error: caught instanceof Error ? caught.message : "Test failed",
        };
      }
    }
    setTestResults(results);
    setTesting(false);
  }

  async function addSelected() {
    if (!detected) return;
    setAdding(true);
    setError(null);
    let added = 0;
    const failed: string[] = [];
    for (const index of [...selected].sort((a, b) => a - b)) {
      const server = detected[index];
      try {
        await apiFetch("/api/servers", {
          method: "POST",
          body: JSON.stringify({
            name: server.name,
            transport: server.transport,
            command: server.command,
            args: server.args,
            url: server.url,
            env: server.env,
            headers: server.headers,
          }),
        });
        added += 1;
      } catch (caught) {
        failed.push(
          `${server.name}: ${caught instanceof Error ? caught.message : "failed"}`,
        );
      }
    }
    setAdding(false);
    onAdded({ added, failed });
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 p-4 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Smart Add"
        className={`${surfaceClass} mx-auto w-full max-w-2xl p-5`}
      >
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wand2 className="h-4 w-4 text-emerald-300" />
          <h2 className="text-base font-semibold text-zinc-100">Smart Add</h2>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close"
          className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="mb-3 text-xs text-zinc-500">
        Paste a JSON MCP config (Claude Desktop style, or a single server
        object) or a command line. Detected servers are added one at a time and
        started so their tools can be discovered.
      </p>

      {error ? <Notice tone="red">{error}</Notice> : null}

      <textarea
        rows={8}
        value={input}
        onChange={(event) => setInput(event.target.value)}
        placeholder={'{\n  "mcpServers": {\n    "filesystem": {\n      "command": "npx",\n      "args": ["-y", "@modelcontextprotocol/server-filesystem", "/tmp"]\n    }\n  }\n}'}
        className={`${inputClass} font-mono text-xs`}
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={runDetect} className={btn.primary}>
          <ScanSearch className="h-4 w-4" />
          Detect servers
        </button>
        <button
          type="button"
          onClick={() => {
            setInput(EXAMPLE);
            setDetected(null);
            setSelected(new Set());
            setError(null);
          }}
          className={btn.secondary}
        >
          Load example
        </button>
        <button type="button" onClick={onCancel} className={btn.secondary}>
          Cancel
        </button>
      </div>

      {detected ? (
        <div className="mt-5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-zinc-100">
              Detected {detected.length}{" "}
              {detected.length === 1 ? "server" : "servers"}
            </h3>
            <Badge tone="zinc">
              {input.trim().startsWith("{") ? "Detected: JSON" : "Detected: Command"}
            </Badge>
          </div>
          <div className="mt-3 divide-y divide-zinc-800/70 rounded-lg border border-zinc-800">
            {detected.map((server, index) => (
              <label
                key={`${server.name}-${index}`}
                className="flex cursor-pointer items-start gap-3 px-4 py-3"
              >
                <input
                  type="checkbox"
                  checked={selected.has(index)}
                  onChange={() => toggle(index)}
                  className="mt-1 h-3.5 w-3.5 accent-emerald-500"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-zinc-100">
                      {server.name}
                    </span>
                    <Badge tone={server.transport === "http" ? "sky" : "zinc"}>
                      {server.transport}
                    </Badge>
                  </span>
                  <span className="mt-1 block break-all font-mono text-[11px] text-zinc-500">
                    {targetSummary(server)}
                  </span>
                  {testResults[index] ? (
                    <span
                      className={`mt-1 block text-[11px] ${
                        testResults[index].ok
                          ? "text-emerald-300"
                          : "text-red-300"
                      }`}
                    >
                      {testResults[index].ok
                        ? `Connected · ${testResults[index].tools} tools`
                        : testResults[index].error ?? "Connection failed"}
                    </span>
                  ) : null}
                </span>
              </label>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void testSelected()}
              disabled={testing || adding || selected.size === 0}
              className={btn.secondary}
            >
              {testing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ScanSearch className="h-4 w-4" />
              )}
              Test Selected
            </button>
            <button
              type="button"
              onClick={addSelected}
              disabled={adding || testing || selected.size === 0}
              className={btn.primary}
            >
              {adding ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Wand2 className="h-4 w-4" />
              )}
              Add {selected.size} selected
            </button>
          </div>
        </div>
      ) : null}
      </div>
    </div>
  );
}
