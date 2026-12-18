import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { getConfig } from "@/lib/config";
import { getDb, type Hub } from "@/lib/db";
import { InputError, NotFoundError } from "@/lib/errors";
import {
  MAX_FILE_BYTES,
  MAX_FILES_PER_HUB,
  createHubFile,
  createMapping,
  deleteHubFile,
  deleteMapping,
  listHubFiles,
  listMappingsForServer,
  materializeServerFiles,
  removeMaterializedServerFiles,
} from "@/lib/files";
import { createHub } from "@/lib/hubs";
import { createServer } from "@/lib/servers";
import { createUser } from "./helpers";

let owner: { id: string };
let hub: Hub;
let otherHub: Hub;

beforeEach(() => {
  owner = createUser();
  hub = createHub(owner.id, "Files Hub");
  otherHub = createHub(owner.id, "Other Files Hub");
});

const b64 = (text: string) => Buffer.from(text, "utf8").toString("base64");

describe("createHubFile / listHubFiles", () => {
  it("stores base64 files encrypted and lists them sorted by name", () => {
    const second = createHubFile(hub.id, {
      name: "z-config.json",
      contentBase64: b64('{"a":1}'),
    });
    const first = createHubFile(hub.id, {
      name: "Alpha.md",
      contentBase64: b64("hello world"),
    });
    expect(second.size).toBe(7);
    expect(first.size).toBe(11);
    expect(listHubFiles(hub.id).map((file) => file.name)).toEqual([
      "Alpha.md",
      "z-config.json",
    ]);
    const raw = getDb()
      .prepare("SELECT contentEnc FROM hub_files WHERE id = ?")
      .get(first.id) as { contentEnc: string };
    expect(raw.contentEnc).toMatch(/^v1:/);
    expect(raw.contentEnc).not.toContain("hello");
  });

  it("validates names, base64, size, duplicates and limits", () => {
    const invalidNames = ["", "   ", 42, "../secret", "dir/file", "..", ".", "a".repeat(121)];
    for (const name of invalidNames) {
      expect(
        () => createHubFile(hub.id, { name, contentBase64: b64("x") }),
        `name ${String(name)}`,
      ).toThrow(InputError);
    }
    expect(() => createHubFile(hub.id, { name: "a.txt" })).toThrow(
      /content is required/,
    );
    expect(() =>
      createHubFile(hub.id, { name: "a.txt", contentBase64: "not base64!" }),
    ).toThrow(/valid base64/);
    expect(() =>
      createHubFile(hub.id, { name: "a.txt", contentBase64: "abc" }),
    ).toThrow(/valid base64/);
    expect(() =>
      createHubFile(hub.id, {
        name: "a.txt",
        contentBase64: Buffer.alloc(MAX_FILE_BYTES + 1).toString("base64"),
      }),
    ).toThrow(/100 KB/);
    expect(() =>
      createHubFile(hub.id, {
        name: "a.txt",
        contentBase64: Buffer.alloc(MAX_FILE_BYTES).toString("base64"),
      }),
    ).not.toThrow();
    expect(() =>
      createHubFile(hub.id, { name: "a.txt", contentBase64: b64("again") }),
    ).toThrow(/already exists/);
    expect(
      () => createHubFile(otherHub.id, { name: "a.txt", contentBase64: b64("ok") }),
    ).not.toThrow();

    for (let i = 0; i < MAX_FILES_PER_HUB - 1; i += 1) {
      createHubFile(hub.id, { name: `file-${i}.txt`, contentBase64: b64("x") });
    }
    expect(listHubFiles(hub.id)).toHaveLength(MAX_FILES_PER_HUB);
    expect(() =>
      createHubFile(hub.id, { name: "overflow.txt", contentBase64: b64("x") }),
    ).toThrow(/up to 5 files/);
    expect(() =>
      createHubFile(otherHub.id, { name: "free.txt", contentBase64: b64("x") }),
    ).not.toThrow();
  });
});

describe("file mappings", () => {
  it("maps hub files to stdio servers and materializes them", async () => {
    const stdio = await createServer(hub.id, { name: "Stdio", command: "node" });
    const http = await createServer(hub.id, {
      name: "Http",
      transport: "http",
      url: "https://example.com/mcp",
    });
    const file = createHubFile(hub.id, {
      name: "service-account.json",
      contentBase64: b64('{"key":"value"}'),
    });
    const mapping = createMapping(hub.id, {
      serverId: stdio.id,
      fileId: file.id,
      envName: "SERVICE_ACCOUNT",
    });
    expect(mapping).toMatchObject({
      serverId: stdio.id,
      fileId: file.id,
      envName: "SERVICE_ACCOUNT",
      fileName: "service-account.json",
    });
    expect(listMappingsForServer(hub.id, stdio.id)).toEqual([mapping]);
    expect(listMappingsForServer(otherHub.id, stdio.id)).toEqual([]);

    const env = materializeServerFiles({ id: stdio.id, hubId: hub.id });
    expect(Object.keys(env)).toEqual(["SERVICE_ACCOUNT"]);
    expect(path.basename(env.SERVICE_ACCOUNT)).toBe("service-account.json");
    expect(env.SERVICE_ACCOUNT.startsWith(path.join(getConfig().dataDir, "run", stdio.id))).toBe(true);
    expect(fs.readFileSync(env.SERVICE_ACCOUNT, "utf8")).toBe('{"key":"value"}');

    await expect(
      Promise.resolve().then(() =>
        createMapping(hub.id, {
          serverId: http.id,
          fileId: file.id,
          envName: "NOPE",
        }),
      ),
    ).rejects.toThrow(/only apply to stdio/);
  });

  it("validates mappings", async () => {
    const stdio = await createServer(hub.id, { name: "Stdio", command: "node" });
    const file = createHubFile(hub.id, {
      name: "c.json",
      contentBase64: b64("{}"),
    });
    const cases: Array<[Record<string, unknown>, RegExp | typeof InputError | typeof NotFoundError]> = [
      [{ fileId: file.id, envName: "A" }, /Server is required/],
      [{ serverId: stdio.id, envName: "A" }, /File is required/],
      [{ serverId: stdio.id, fileId: file.id }, /must start with a letter or underscore/],
      [{ serverId: stdio.id, fileId: file.id, envName: "1BAD" }, InputError],
      [{ serverId: stdio.id, fileId: file.id, envName: "BAD-KEY" }, InputError],
      [{ serverId: "missing", fileId: file.id, envName: "A" }, NotFoundError],
      [{ serverId: stdio.id, fileId: "missing", envName: "A" }, NotFoundError],
    ];
    for (const [input, expected] of cases) {
      expect(() => createMapping(hub.id, input)).toThrow(expected as never);
    }
    createMapping(hub.id, { serverId: stdio.id, fileId: file.id, envName: "_OK_1" });
    expect(() =>
      createMapping(hub.id, { serverId: stdio.id, fileId: file.id, envName: "_OK_1" }),
    ).toThrow(/already mapped/);
    const other = await createServer(otherHub.id, { name: "Other", command: "node" });
    expect(() =>
      createMapping(otherHub.id, { serverId: stdio.id, fileId: file.id, envName: "X" }),
    ).toThrow(NotFoundError);
    expect(() =>
      createMapping(otherHub.id, { serverId: other.id, fileId: file.id, envName: "X" }),
    ).toThrow(NotFoundError);
  });

  it("removes materialized files when mappings or files are deleted", async () => {
    const server = await createServer(hub.id, { name: "Stdio", command: "node" });
    const file = createHubFile(hub.id, { name: "nested.json", contentBase64: b64("{}") });
    const mapping = createMapping(hub.id, {
      serverId: server.id,
      fileId: file.id,
      envName: "NESTED",
    });
    const env = materializeServerFiles({ id: server.id, hubId: hub.id });
    deleteMapping(hub.id, mapping.id);
    expect(fs.existsSync(env.NESTED)).toBe(false);
    expect(listMappingsForServer(hub.id, server.id)).toEqual([]);
    expect(() => deleteMapping(hub.id, mapping.id)).toThrow(NotFoundError);
    expect(() => deleteMapping(otherHub.id, mapping.id)).toThrow(NotFoundError);

    const second = createMapping(hub.id, {
      serverId: server.id,
      fileId: file.id,
      envName: "NESTED",
    });
    expect(second.envName).toBe("NESTED");
    const rematerialized = materializeServerFiles({ id: server.id, hubId: hub.id });
    expect(fs.existsSync(rematerialized.NESTED)).toBe(true);
    const before = Date.now();
    deleteHubFile(hub.id, file.id);
    expect(fs.existsSync(rematerialized.NESTED)).toBe(false);
    expect(listMappingsForServer(hub.id, server.id)).toEqual([]);
    const row = getDb()
      .prepare("SELECT updatedAt FROM servers WHERE id = ?")
      .get(server.id) as { updatedAt: number };
    expect(row.updatedAt).toBeGreaterThanOrEqual(before);
    expect(() => deleteHubFile(hub.id, file.id)).toThrow(NotFoundError);
    expect(() => deleteHubFile(otherHub.id, file.id)).toThrow(NotFoundError);
  });
});

describe("materializeServerFiles / removeMaterializedServerFiles", () => {
  it("returns an empty env when nothing is mapped and cleans run dirs", async () => {
    const server = await createServer(hub.id, { name: "Plain", command: "node" });
    expect(materializeServerFiles({ id: server.id, hubId: hub.id })).toEqual({});
    const runDir = path.join(getConfig().dataDir, "run", server.id);
    expect(fs.existsSync(runDir)).toBe(false);
    const file = createHubFile(hub.id, { name: "a.txt", contentBase64: b64("a") });
    createMapping(hub.id, { serverId: server.id, fileId: file.id, envName: "A_FILE" });
    materializeServerFiles({ id: server.id, hubId: hub.id });
    expect(fs.existsSync(runDir)).toBe(true);
    removeMaterializedServerFiles(server.id);
    expect(fs.existsSync(runDir)).toBe(false);
    expect(() => removeMaterializedServerFiles("never-existed")).not.toThrow();
  });
});
