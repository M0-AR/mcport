import { decryptJson, encryptJson, randomId } from "./crypto";
import { getDb, type ProviderKeyRow } from "./db";
import { InputError } from "./errors";
import { logEvent } from "./logs";
import { PROVIDERS, type ProviderId } from "./provider-meta";

export type SerializedProviderKey = {
  provider: ProviderId;
  name: string;
  hint: string;
  createdAt: number;
  updatedAt: number;
};

const PROVIDER_IDS = new Set<string>(PROVIDERS.map((provider) => provider.id));

function normalizeProvider(value: unknown): ProviderId {
  if (typeof value !== "string" || !PROVIDER_IDS.has(value)) {
    throw new InputError("Unknown AI provider");
  }
  return value as ProviderId;
}

export function serializeProviderKey(
  row: ProviderKeyRow,
): SerializedProviderKey {
  const provider = row.provider as ProviderId;
  const meta = PROVIDERS.find((item) => item.id === provider);
  const secret = decryptJson<{ key?: string }>(row.keyEnc, {}).key ?? "";
  return {
    provider,
    name: meta?.name ?? row.provider,
    hint: secret ? `…${secret.slice(-4)}` : "set",
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function listProviderKeys(hubId: string): SerializedProviderKey[] {
  const rows = getDb()
    .prepare("SELECT * FROM provider_keys WHERE hubId = ? ORDER BY provider ASC")
    .all(hubId) as ProviderKeyRow[];
  return rows.map(serializeProviderKey);
}

export function saveProviderKey(
  hubId: string,
  providerRaw: unknown,
  rawKey: unknown,
): SerializedProviderKey {
  const provider = normalizeProvider(providerRaw);
  if (typeof rawKey !== "string" || !rawKey.trim()) {
    throw new InputError("API key is required");
  }
  const key = rawKey.trim();
  if (key.length > 400) throw new InputError("API key is too long");

  const db = getDb();
  const now = Date.now();
  const keyEnc = encryptJson({ key })!;
  const existing = db
    .prepare("SELECT * FROM provider_keys WHERE hubId = ? AND provider = ?")
    .get(hubId, provider) as ProviderKeyRow | undefined;

  if (existing) {
    db.prepare(
      "UPDATE provider_keys SET keyEnc = ?, updatedAt = ? WHERE id = ?",
    ).run(keyEnc, now, existing.id);
    logEvent({
      hubId,
      source: "auth",
      event: "provider_key_updated",
      message: `Updated ${provider} API key`,
    });
    return serializeProviderKey({ ...existing, keyEnc, updatedAt: now });
  }

  const row: ProviderKeyRow = {
    id: randomId(),
    hubId,
    provider,
    keyEnc,
    createdAt: now,
    updatedAt: now,
  };
  db.prepare(
    `INSERT INTO provider_keys (id, hubId, provider, keyEnc, createdAt, updatedAt)
     VALUES (@id, @hubId, @provider, @keyEnc, @createdAt, @updatedAt)`,
  ).run(row);
  logEvent({
    hubId,
    source: "auth",
    event: "provider_key_created",
    message: `Saved ${provider} API key`,
  });
  return serializeProviderKey(row);
}

export function deleteProviderKey(hubId: string, providerRaw: unknown): void {
  const provider = normalizeProvider(providerRaw);
  getDb()
    .prepare("DELETE FROM provider_keys WHERE hubId = ? AND provider = ?")
    .run(hubId, provider);
  logEvent({
    hubId,
    source: "auth",
    event: "provider_key_deleted",
    message: `Deleted ${provider} API key`,
  });
}

export function getProviderSecret(
  hubId: string,
  providerRaw: unknown,
): string | null {
  const provider = normalizeProvider(providerRaw);
  const row = getDb()
    .prepare("SELECT * FROM provider_keys WHERE hubId = ? AND provider = ?")
    .get(hubId, provider) as ProviderKeyRow | undefined;
  if (!row) return null;
  return decryptJson<{ key?: string }>(row.keyEnc, {}).key ?? null;
}
