import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll } from "vitest";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcport-unit-"));

process.env.MCPORT_DATA_DIR = dataDir;
process.env.MCPORT_SECRET = "unit-test-master-secret";
process.env.BETTER_AUTH_SECRET = "unit-test-auth-secret";
process.env.APP_URL = "http://localhost:3520";
process.env.BETTER_AUTH_URL = "http://localhost:3520";
process.env.MCPORT_CONNECT_TIMEOUT_MS = "2000";
process.env.MCPORT_CALL_TIMEOUT_MS = "2000";

afterAll(() => {
  const store = globalThis as unknown as {
    __mcportDb?: { close(): void };
  };
  try {
    store.__mcportDb?.close();
  } catch {
    // already closed
  }
  delete store.__mcportDb;
  fs.rmSync(dataDir, { recursive: true, force: true });
});
