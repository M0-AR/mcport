import fs from "node:fs";
import path from "node:path";
import { getDataDir } from "./config";
import { decryptJson, encryptJson, randomId } from "./crypto";
import { getDb } from "./db";
import { InputError, NotFoundError } from "./errors";

export const MAX_FILE_BYTES = 100 * 1024;
export const MAX_FILES_PER_HUB = 5;

type HubFileRow = {
  id: string;
  hubId: string;
  name: string;
  contentEnc: string;
  size: number;
  createdAt: number;
  updatedAt: number;
};

export type SerializedHubFile = {
  id: string;
  name: string;
  size: number;
  createdAt: number;
  updatedAt: number;
};

export type SerializedFileMapping = {
  id: string;
  serverId: string;
  fileId: string;
  envName: string;
  fileName: string;
  createdAt: number;
};

export function listHubFiles(hubId: string): SerializedHubFile[] {
  const rows = getDb()
    .prepare(
      "SELECT id, name, size, createdAt, updatedAt FROM hub_files WHERE hubId = ? ORDER BY name COLLATE NOCASE ASC",
    )
    .all(hubId) as Omit<HubFileRow, "contentEnc" | "hubId">[];
  return rows;
}

export function listMappingsForServer(
  hubId: string,
  serverId: string,
): SerializedFileMapping[] {
  return getDb()
    .prepare(
      `SELECT m.id, m.serverId, m.fileId, m.envName, m.createdAt, f.name AS fileName
       FROM server_file_mappings m
       JOIN hub_files f ON f.id = m.fileId
       WHERE m.hubId = ? AND m.serverId = ?
       ORDER BY m.envName COLLATE NOCASE ASC`,
    )
    .all(hubId, serverId) as SerializedFileMapping[];
}

function normalizeFileName(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new InputError("File name is required");
  }
  const name = value.trim();
  if (name.length > 120) {
    throw new InputError("File name must be 120 characters or fewer");
  }
  if (name !== path.basename(name) || name === "." || name === "..") {
    throw new InputError("File name must not contain a path");
  }
  return name;
}

export function createHubFile(
  hubId: string,
  input: Record<string, unknown>,
): SerializedHubFile {
  const name = normalizeFileName(input.name);
  if (typeof input.contentBase64 !== "string") {
    throw new InputError("File content is required");
  }
  if (
    input.contentBase64.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(input.contentBase64)
  ) {
    throw new InputError("File content must be valid base64");
  }
  const buffer = Buffer.from(input.contentBase64, "base64");
  if (buffer.byteLength > MAX_FILE_BYTES) {
    throw new InputError("Files must be 100 KB or smaller");
  }
  const db = getDb();
  const count = db
    .prepare("SELECT COUNT(*) AS count FROM hub_files WHERE hubId = ?")
    .get(hubId) as { count: number };
  if (count.count >= MAX_FILES_PER_HUB) {
    throw new InputError(
      `Each hub can store up to ${MAX_FILES_PER_HUB} files. Delete one first.`,
    );
  }
  const existing = db
    .prepare("SELECT 1 FROM hub_files WHERE hubId = ? AND name = ?")
    .get(hubId, name);
  if (existing) {
    throw new InputError("A file with that name already exists");
  }
  const now = Date.now();
  const id = randomId();
  db.prepare(
    "INSERT INTO hub_files (id, hubId, name, contentEnc, size, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run(
    id,
    hubId,
    name,
    encryptJson({ contentBase64: input.contentBase64 }),
    buffer.byteLength,
    now,
    now,
  );
  return { id, name, size: buffer.byteLength, createdAt: now, updatedAt: now };
}

export function deleteHubFile(hubId: string, id: string): void {
  const db = getDb();
  const existing = db
    .prepare("SELECT name FROM hub_files WHERE id = ? AND hubId = ?")
    .get(id, hubId) as { name: string } | undefined;
  if (!existing) throw new NotFoundError("File not found");
  const affected = db
    .prepare(
      "SELECT DISTINCT serverId FROM server_file_mappings WHERE fileId = ? AND hubId = ?",
    )
    .all(id, hubId) as { serverId: string }[];
  const now = Date.now();
  const remove = db.transaction(() => {
    db.prepare("DELETE FROM server_file_mappings WHERE fileId = ? AND hubId = ?").run(
      id,
      hubId,
    );
    for (const server of affected) {
      db.prepare("UPDATE servers SET updatedAt = ? WHERE id = ? AND hubId = ?").run(
        now,
        server.serverId,
        hubId,
      );
    }
    db.prepare("DELETE FROM hub_files WHERE id = ? AND hubId = ?").run(id, hubId);
  });
  remove();
  for (const server of affected) {
    removeRunFile(server.serverId, existing.name);
  }
}

export function createMapping(
  hubId: string,
  input: Record<string, unknown>,
): SerializedFileMapping {
  const serverId = String(input.serverId ?? "").trim();
  const fileId = String(input.fileId ?? "").trim();
  const envName = String(input.envName ?? "").trim();
  if (!serverId) throw new InputError("Server is required");
  if (!fileId) throw new InputError("File is required");
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(envName)) {
    throw new InputError(
      "Environment variable names must start with a letter or underscore and contain only letters, digits, and underscores",
    );
  }
  const db = getDb();
  const server = db
    .prepare("SELECT id, transport FROM servers WHERE id = ? AND hubId = ?")
    .get(serverId, hubId) as { id: string; transport: string } | undefined;
  if (!server) throw new NotFoundError("Server not found");
  if (server.transport !== "stdio") {
    throw new InputError("File mappings only apply to stdio servers");
  }
  const file = db
    .prepare("SELECT name FROM hub_files WHERE id = ? AND hubId = ?")
    .get(fileId, hubId) as { name: string } | undefined;
  if (!file) throw new NotFoundError("File not found");
  const duplicate = db
    .prepare("SELECT 1 FROM server_file_mappings WHERE serverId = ? AND envName = ?")
    .get(serverId, envName);
  if (duplicate) {
    throw new InputError("That environment variable is already mapped");
  }
  const id = randomId();
  const now = Date.now();
  db.prepare(
    "INSERT INTO server_file_mappings (id, hubId, serverId, fileId, envName, createdAt) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(id, hubId, serverId, fileId, envName, now);
  db.prepare("UPDATE servers SET updatedAt = ? WHERE id = ? AND hubId = ?").run(
    now,
    serverId,
    hubId,
  );
  return { id, serverId, fileId, envName, fileName: file.name, createdAt: now };
}

export function deleteMapping(hubId: string, id: string): void {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT m.serverId, f.name
       FROM server_file_mappings m
       JOIN hub_files f ON f.id = m.fileId
       WHERE m.id = ? AND m.hubId = ?`,
    )
    .get(id, hubId) as { serverId: string; name: string } | undefined;
  if (!row) throw new NotFoundError("File mapping not found");
  const now = Date.now();
  db.prepare("DELETE FROM server_file_mappings WHERE id = ? AND hubId = ?").run(
    id,
    hubId,
  );
  db.prepare("UPDATE servers SET updatedAt = ? WHERE id = ? AND hubId = ?").run(
    now,
    row.serverId,
    hubId,
  );
  removeRunFile(row.serverId, row.name);
}

function removeRunFile(serverId: string, fileName: string): void {
  try {
    fs.rmSync(path.join(getDataDir(), "run", serverId, path.basename(fileName)), {
      force: true,
    });
  } catch {
    return;
  }
}

export function removeMaterializedServerFiles(serverId: string): void {
  try {
    fs.rmSync(path.join(getDataDir(), "run", serverId), {
      recursive: true,
      force: true,
    });
  } catch {
    return;
  }
}

export function materializeServerFiles(server: {
  id: string;
  hubId: string;
}): Record<string, string> {
  const rows = getDb()
    .prepare(
      `SELECT m.envName, f.name, f.contentEnc
       FROM server_file_mappings m
       JOIN hub_files f ON f.id = m.fileId
       WHERE m.hubId = ? AND m.serverId = ?`,
    )
    .all(server.hubId, server.id) as {
    envName: string;
    name: string;
    contentEnc: string;
  }[];
  if (rows.length === 0) return {};
  const dir = path.join(getDataDir(), "run", server.id);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const env: Record<string, string> = {};
  for (const row of rows) {
    const payload = decryptJson<{ contentBase64: string } | null>(
      row.contentEnc,
      null,
    );
    if (!payload) continue;
    const target = path.join(dir, path.basename(row.name));
    fs.writeFileSync(target, Buffer.from(payload.contentBase64, "base64"), {
      mode: 0o600,
    });
    env[row.envName] = target;
  }
  return env;
}
