"use client";

import { Loader2, X, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiFetch } from "@/lib/client";
import type { DiscoveryResult, SerializedServer, TransportKind } from "@/lib/types";
import { btn, inputClass, labelClass, surfaceClass } from "@/components/ui";

function parseArgs(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function parseKeyValues(
  text: string,
  label: string,
  separator: "=" | ":",
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const index = line.indexOf(separator);
    if (index <= 0) {
      throw new Error(`${label}: invalid line "${line}". Use KEY${separator}VALUE format.`);
    }
    const key = line.slice(0, index).trim();
    const value = line.slice(index + 1).trim();
    if (!key) {
      throw new Error(`${label}: missing name in line "${line}"`);
    }
    result[key] = value;
  }
  return result;
}

export function ServerForm({
  server,
  onSaved,
  onCancel,
}: {
  server?: SerializedServer;
  onSaved?: (result: { discovery?: DiscoveryResult }) => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const editing = Boolean(server);
  const [name, setName] = useState(server?.name ?? "");
  const [description, setDescription] = useState(server?.description ?? "");
  const [transport, setTransport] = useState<TransportKind>(
    server?.transport ?? "stdio",
  );
  const [command, setCommand] = useState(server?.command ?? "");
  const [argsText, setArgsText] = useState(server?.args.join("\n") ?? "");
  const [url, setUrl] = useState(server?.url ?? "");
  const [envText, setEnvText] = useState("");
  const [headersText, setHeadersText] = useState("");
  const [clearSecrets, setClearSecrets] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    tools: number;
    error?: string;
  } | null>(null);

  const existingEnvKeys = server?.envKeys ?? [];
  const existingHeaderKeys = server?.headerKeys ?? [];

  async function testConnection() {
    setError(null);
    setTesting(true);
    setTestResult(null);
    try {
      const payload: Record<string, unknown> = { transport };
      if (transport === "stdio") {
        payload.command = command.trim();
        payload.args = parseArgs(argsText);
        const env = parseKeyValues(envText, "Environment variables", "=");
        if (Object.keys(env).length > 0) payload.env = env;
      } else {
        payload.url = url.trim();
        const headers = parseKeyValues(headersText, "Headers", ":");
        if (Object.keys(headers).length > 0) payload.headers = headers;
      }
      const result = await apiFetch<{
        ok: boolean;
        tools: number;
        error?: string;
      }>("/api/servers/test", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setTestResult(result);
    } catch (caught) {
      setTestResult({
        ok: false,
        tools: 0,
        error: caught instanceof Error ? caught.message : "Test failed",
      });
    } finally {
      setTesting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        description: description.trim(),
      };
      if (transport === "stdio") {
        payload.command = command.trim();
        payload.args = parseArgs(argsText);
        const env = parseKeyValues(envText, "Environment variables", "=");
        if (Object.keys(env).length > 0) payload.env = env;
      } else {
        payload.url = url.trim();
        const headers = parseKeyValues(headersText, "Headers", ":");
        if (Object.keys(headers).length > 0) payload.headers = headers;
      }

      if (editing && server) {
        if (clearSecrets) payload.clearSecrets = true;
        await apiFetch(`/api/servers/${server.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        router.refresh();
        onSaved?.({});
      } else {
        payload.transport = transport;
        const result = await apiFetch<{
          server: SerializedServer;
          discovery?: DiscoveryResult;
        }>("/api/servers", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        router.refresh();
        onSaved?.({ discovery: result.discovery });
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className={`${surfaceClass} p-5`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-base font-semibold text-zinc-100">
            {editing ? `Edit ${server?.name}` : "Add MCP server"}
          </h2>
          {editing ? (
            <span className="font-mono text-xs text-zinc-500">
              transport: {server?.transport}
            </span>
          ) : null}
        </div>
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {error ? (
        <div className="mb-4 rounded-lg border border-red-900/70 bg-red-950/40 px-3 py-2 text-sm text-red-200">
          {error}
        </div>
      ) : null}

      {testResult ? (
        <div
          className={
            testResult.ok
              ? "mb-4 rounded-lg border border-emerald-900/70 bg-emerald-950/30 px-3 py-2 text-sm text-emerald-200"
              : "mb-4 rounded-lg border border-red-900/70 bg-red-950/40 px-3 py-2 text-sm text-red-200"
          }
        >
          {testResult.ok
            ? `Connection succeeded. Found ${testResult.tools} ${testResult.tools === 1 ? "tool" : "tools"}.`
            : `Connection failed: ${testResult.error ?? "unknown error"}`}
        </div>
      ) : null}

      <div className="space-y-4">
        <div>
          <label htmlFor="server-name" className={labelClass}>
            Name
          </label>
          <input
            id="server-name"
            type="text"
            required
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="filesystem"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="server-description" className={labelClass}>
            Description
          </label>
          <input
            id="server-description"
            type="text"
            maxLength={500}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="(Optional) Brief description of the server's purpose"
            className={inputClass}
          />
        </div>

        {editing ? null : (
          <div>
            <span className={labelClass}>Transport</span>
            <div className="grid grid-cols-2 gap-2">
              {(["stdio", "http"] as TransportKind[]).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setTransport(option)}
                  className={
                    transport === option
                      ? "rounded-lg border border-emerald-500/60 bg-emerald-500/10 px-3 py-2 text-left text-sm text-emerald-200"
                      : "rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-left text-sm text-zinc-400 hover:border-zinc-700"
                  }
                >
                  <span className="block font-medium">
                    {option === "stdio" ? "stdio" : "HTTP"}
                  </span>
                  <span className="mt-0.5 block text-xs text-zinc-500">
                    {option === "stdio"
                      ? "Local command (npx, uvx, node…)"
                      : "Remote streamable HTTP URL"}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {transport === "stdio" ? (
          <>
            <div>
              <label htmlFor="server-command" className={labelClass}>
                Command
              </label>
              <input
                id="server-command"
                type="text"
                required
                value={command}
                onChange={(event) => setCommand(event.target.value)}
                placeholder="npx"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="server-args" className={labelClass}>
                Arguments
              </label>
              <textarea
                id="server-args"
                rows={3}
                value={argsText}
                onChange={(event) => setArgsText(event.target.value)}
                placeholder={"-y\n@modelcontextprotocol/server-filesystem\n/tmp"}
                className={`${inputClass} font-mono`}
              />
              <p className="mt-1 text-xs text-zinc-500">
                One argument per line.
              </p>
            </div>
            <div>
              <label htmlFor="server-env" className={labelClass}>
                Environment variables
              </label>
              <textarea
                id="server-env"
                rows={3}
                value={envText}
                onChange={(event) => setEnvText(event.target.value)}
                placeholder="API_KEY=your-secret-value"
                className={`${inputClass} font-mono`}
              />
              <p className="mt-1 text-xs text-zinc-500">
                Optional, one KEY=value per line. Values are encrypted at rest
                and never returned by the API.
                {editing && existingEnvKeys.length > 0
                  ? ` Saved keys: ${existingEnvKeys.join(", ")}. Leave blank to keep them.`
                  : ""}
              </p>
              {editing && existingEnvKeys.length > 0 ? (
                <label className="mt-2 flex items-center gap-2 text-xs text-zinc-400">
                  <input
                    type="checkbox"
                    checked={clearSecrets}
                    onChange={(event) => setClearSecrets(event.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-500"
                  />
                  Remove saved environment variables
                </label>
              ) : null}
            </div>
          </>
        ) : (
          <>
            <div>
              <label htmlFor="server-url" className={labelClass}>
                URL
              </label>
              <input
                id="server-url"
                type="url"
                required
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://example.com/mcp"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="server-headers" className={labelClass}>
                Headers
              </label>
              <textarea
                id="server-headers"
                rows={3}
                value={headersText}
                onChange={(event) => setHeadersText(event.target.value)}
                placeholder="Authorization: Bearer your-token"
                className={`${inputClass} font-mono`}
              />
              <p className="mt-1 text-xs text-zinc-500">
                Optional, one Header-Name: value per line. Values are encrypted
                at rest and never returned by the API.
                {editing && existingHeaderKeys.length > 0
                  ? ` Saved headers: ${existingHeaderKeys.join(", ")}. Leave blank to keep them.`
                  : ""}
              </p>
              {editing && existingHeaderKeys.length > 0 ? (
                <label className="mt-2 flex items-center gap-2 text-xs text-zinc-400">
                  <input
                    type="checkbox"
                    checked={clearSecrets}
                    onChange={(event) => setClearSecrets(event.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-500"
                  />
                  Remove saved headers
                </label>
              ) : null}
            </div>
          </>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="submit" disabled={submitting} className={btn.primary}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {editing ? "Save changes" : "Add server"}
        </button>
        {!editing ? (
          <button
            type="button"
            onClick={testConnection}
            disabled={testing || submitting}
            className={btn.secondary}
          >
            {testing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Zap className="h-4 w-4" />
            )}
            Test connection
          </button>
        ) : null}
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className={btn.secondary}
          >
            Cancel
          </button>
        ) : null}
        {!editing ? (
          <p className="text-xs text-zinc-500">
            Tools are discovered automatically after the server starts.
          </p>
        ) : null}
      </div>
    </form>
  );
}
