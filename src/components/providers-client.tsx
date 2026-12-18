"use client";

import { Loader2, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Badge,
  Notice,
  PageHeader,
  btn,
  inputClass,
  labelClass,
  surfaceClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/client";
import { relativeTime } from "@/lib/format";
import { PROVIDERS } from "@/lib/provider-meta";

type ProviderKeyView = {
  provider: string;
  name: string;
  hint: string;
  createdAt: number;
  updatedAt: number;
};

export function ProvidersClient({
  keys,
  hubName,
  canManage,
}: {
  keys: ProviderKeyView[];
  hubName: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const existing = new Map(keys.map((key) => [key.provider, key]));

  async function save(provider: string, name: string) {
    const value = (values[provider] ?? "").trim();
    if (!value) {
      setError("Paste an API key first");
      return;
    }
    setBusy(provider);
    setError(null);
    setNotice(null);
    try {
      await apiFetch("/api/providers", {
        method: "POST",
        body: JSON.stringify({ provider, key: value }),
      });
      setValues((current) => ({ ...current, [provider]: "" }));
      setNotice(`${name} API key saved.`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save key");
    } finally {
      setBusy(null);
    }
  }

  async function remove(provider: string, name: string) {
    const confirmed = window.confirm(
      `Delete the ${name} API key? Models from this provider will stop working in the playground.`,
    );
    if (!confirmed) return;
    setBusy(provider);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/providers?provider=${provider}`, {
        method: "DELETE",
      });
      setNotice(`${name} API key deleted.`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete key");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="AI Provider Keys"
        description={`Add provider API keys for the ${hubName} hub. Keys are stored encrypted and never shown again.`}
      />

      {!canManage ? (
        <Notice>
          Only hub owners and admins can manage provider API keys. You can
          still use the playground with the keys the hub has set.
        </Notice>
      ) : null}
      {notice ? <Notice>{notice}</Notice> : null}
      {error ? <Notice tone="red">{error}</Notice> : null}

      <div className="space-y-4">
        {PROVIDERS.map((provider) => {
          const key = existing.get(provider.id);
          const saving = busy === provider.id;
          return (
            <div key={provider.id} className={`${surfaceClass} p-5`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-zinc-100">
                      {provider.name}
                    </h2>
                    {key ? (
                      <Badge tone="emerald">Set</Badge>
                    ) : (
                      <Badge tone="zinc">Not set</Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">API Key</p>
                  {key ? (
                    <p className="mt-1 font-mono text-[11px] text-zinc-500">
                      {key.hint} · Updated {relativeTime(key.updatedAt)}
                    </p>
                  ) : null}
                </div>
              </div>

              {canManage ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void save(provider.id, provider.name);
                  }}
                  className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
                >
                <div className="flex-1">
                  <label
                    htmlFor={`provider-${provider.id}`}
                    className={labelClass}
                  >
                    API key
                  </label>
                  <input
                    id={`provider-${provider.id}`}
                    type="password"
                    autoComplete="off"
                    value={values[provider.id] ?? ""}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        [provider.id]: event.target.value,
                      }))
                    }
                    placeholder={
                      key ? "Paste a new key to replace it" : "Paste your key"
                    }
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className={btn.primary}
                  >
                    {saving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(provider.id, provider.name)}
                    disabled={saving || !key}
                    className={btn.danger}
                  >
                    {saving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                    Delete
                  </button>
                  </div>
                </form>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
