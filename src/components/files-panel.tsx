"use client";

import { FileUp, Loader2, Trash2 } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { Badge, EmptyState, Notice, btn, inputClass, surfaceClass } from "@/components/ui";
import { apiFetch } from "@/lib/client";
import { formatDateTime } from "@/lib/format";
import type { TransportKind } from "@/lib/types";

type HubFile = {
  id: string;
  name: string;
  size: number;
  createdAt: number;
  updatedAt: number;
};

type FileMapping = {
  id: string;
  serverId: string;
  fileId: string;
  envName: string;
  fileName: string;
  createdAt: number;
};

type FilesResponse = {
  files: HubFile[];
  mappings: FileMapping[];
  limits: { maxFileBytes: number; maxFiles: number };
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the file"));
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const index = result.indexOf(",");
      if (index === -1) {
        reject(new Error("Could not read the file"));
        return;
      }
      resolve(result.slice(index + 1));
    };
    reader.readAsDataURL(file);
  });
}

export function FilesPanel({
  serverId,
  transport,
}: {
  serverId: string;
  transport: TransportKind;
}) {
  const [data, setData] = useState<FilesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fileId, setFileId] = useState("");
  const [envName, setEnvName] = useState("");
  const uploadRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const payload = await apiFetch<FilesResponse>(
        `/api/files?serverId=${encodeURIComponent(serverId)}`,
      );
      setData(payload);
      setFileId((current) =>
        payload.files.some((file) => file.id === current)
          ? current
          : (payload.files[0]?.id ?? ""),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load files");
    } finally {
      setLoading(false);
    }
  }, [serverId]);

  useEffect(() => {
    let cancelled = false;
    apiFetch<FilesResponse>(
      `/api/files?serverId=${encodeURIComponent(serverId)}`,
    )
      .then((payload) => {
        if (cancelled) return;
        setData(payload);
        setFileId((current) =>
          payload.files.some((file) => file.id === current)
            ? current
            : (payload.files[0]?.id ?? ""),
        );
      })
      .catch((caught) => {
        if (cancelled) return;
        setError(
          caught instanceof Error ? caught.message : "Could not load files",
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [serverId]);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (data && file.size > data.limits.maxFileBytes) {
      setError(`Files must be ${formatBytes(data.limits.maxFileBytes)} or smaller.`);
      return;
    }
    setBusy("upload");
    setError(null);
    setNotice(null);
    try {
      const contentBase64 = await readAsBase64(file);
      await apiFetch("/api/files", {
        method: "POST",
        body: JSON.stringify({ name: file.name, contentBase64 }),
      });
      setNotice(`Uploaded ${file.name}.`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Upload failed");
    } finally {
      setBusy(null);
    }
  }

  async function removeFile(file: HubFile) {
    const confirmed = window.confirm(
      `Delete "${file.name}" from this hub? Any file mappings that use it will be removed.`,
    );
    if (!confirmed) return;
    setBusy(file.id);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/files?id=${encodeURIComponent(file.id)}`, {
        method: "DELETE",
      });
      setNotice(`Deleted ${file.name}.`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Delete failed");
    } finally {
      setBusy(null);
    }
  }

  async function addMapping() {
    if (!fileId || !envName.trim()) return;
    setBusy("mapping");
    setError(null);
    setNotice(null);
    try {
      await apiFetch("/api/files/mappings", {
        method: "POST",
        body: JSON.stringify({ serverId, fileId, envName: envName.trim() }),
      });
      setEnvName("");
      setNotice("File mapping added.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not add mapping");
    } finally {
      setBusy(null);
    }
  }

  async function removeMapping(mapping: FileMapping) {
    setBusy(mapping.id);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(
        `/api/files/mappings?id=${encodeURIComponent(mapping.id)}`,
        { method: "DELETE" },
      );
      setNotice("File mapping removed.");
      await load();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not remove mapping",
      );
    } finally {
      setBusy(null);
    }
  }

  if (loading && !data) {
    return (
      <div className={`${surfaceClass} flex items-center gap-2 p-5 text-sm text-zinc-500`}>
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading files
      </div>
    );
  }

  const files = data?.files ?? [];
  const mappings = data?.mappings ?? [];
  const limits = data?.limits ?? { maxFileBytes: 100 * 1024, maxFiles: 5 };

  return (
    <div className="space-y-4">
      {error ? <Notice tone="red">{error}</Notice> : null}
      {notice ? <Notice>{notice}</Notice> : null}

      <div className={`${surfaceClass} p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-100">
            Credential files
          </h2>
          <Badge tone="zinc">
            {files.length} / {limits.maxFiles}
          </Badge>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-zinc-500">
          Upload a service-account JSON, certificate, or other config file.
          Files are encrypted at rest, scoped to this hub, and can be reused by
          multiple servers. Up to {formatBytes(limits.maxFileBytes)} each.
        </p>

        <div className="mt-4">
          <button
            type="button"
            onClick={() => uploadRef.current?.click()}
            disabled={busy !== null || files.length >= limits.maxFiles}
            className={btn.secondary}
          >
            {busy === "upload" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileUp className="h-4 w-4" />
            )}
            Upload file
          </button>
          <input
            ref={uploadRef}
            type="file"
            onChange={upload}
            className="hidden"
          />
        </div>

        {files.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No files uploaded"
              description="Upload a credential file to make it available to this hub."
            />
          </div>
        ) : (
          <div className="mt-4 divide-y divide-zinc-800/70 rounded-lg border border-zinc-800">
            {files.map((file) => (
              <div
                key={file.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3"
              >
                <div className="min-w-0">
                  <p className="break-all font-mono text-xs text-zinc-200">
                    {file.name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    {formatBytes(file.size)} · uploaded{" "}
                    {formatDateTime(file.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeFile(file)}
                  disabled={busy !== null}
                  className={btn.secondary}
                >
                  {busy === file.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={`${surfaceClass} p-5`}>
        <h2 className="text-sm font-semibold text-zinc-100">File mappings</h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-500">
          {transport === "stdio"
            ? "Map a file to an environment variable. When this server starts, MCPort writes the file for it and points the variable at the file."
            : "File mappings apply to stdio servers. This server connects over HTTP, so it does not read local files."}
        </p>

        {mappings.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-500">No mappings yet.</p>
        ) : (
          <div className="mt-3 divide-y divide-zinc-800/70 rounded-lg border border-zinc-800">
            {mappings.map((mapping) => (
              <div
                key={mapping.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3"
              >
                <div className="min-w-0">
                  <code className="break-all font-mono text-xs text-emerald-300">
                    {mapping.envName}
                  </code>
                  <p className="mt-0.5 break-all text-[11px] text-zinc-500">
                    {mapping.fileName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeMapping(mapping)}
                  disabled={busy !== null}
                  className={btn.secondary}
                >
                  {busy === mapping.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}

        {transport === "stdio" && files.length > 0 ? (
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <select
              value={fileId}
              onChange={(event) => setFileId(event.target.value)}
              className={`${inputClass} sm:w-64`}
            >
              {files.map((file) => (
                <option key={file.id} value={file.id}>
                  {file.name}
                </option>
              ))}
            </select>
            <input
              value={envName}
              onChange={(event) => setEnvName(event.target.value)}
              placeholder="ENV_VAR_NAME"
              className={`${inputClass} font-mono sm:flex-1`}
            />
            <button
              type="button"
              onClick={addMapping}
              disabled={busy !== null || !fileId || !envName.trim()}
              className={btn.primary}
            >
              {busy === "mapping" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
              Add mapping
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
