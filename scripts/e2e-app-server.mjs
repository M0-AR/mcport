import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(root, ".e2e-data");
const port = process.env.E2E_APP_PORT || "3520";
const anchor = process.env.E2E_ANCHOR || new Date().toISOString();

const env = {
  ...process.env,
  APP_URL: `http://localhost:${port}`,
  BETTER_AUTH_URL: `http://localhost:${port}`,
  MCPORT_DATA_DIR: dataDir,
  MCPORT_SECRET: "e2e-master-secret",
  BETTER_AUTH_SECRET: "e2e-auth-secret",
  ANTHROPIC_BASE_URL: "http://127.0.0.1:3521",
  MCPORT_STDIO_SANDBOX: "off",
  MCPORT_CONNECT_TIMEOUT_MS: "15000",
  MCPORT_CALL_TIMEOUT_MS: "20000",
  E2E_ANCHOR: anchor,
  PORT: port,
  NODE_ENV: "production",
  MCPORT_E2E: "1",
};

fs.rmSync(dataDir, { recursive: true, force: true });
fs.mkdirSync(dataDir, { recursive: true });

const tsxBin = path.join(root, "node_modules", ".bin", "tsx");
const seed = spawnSync(
  tsxBin,
  [
    "scripts/seed.ts",
    "--data-dir",
    dataDir,
    "--anchor",
    anchor,
    "--summary",
    "json",
  ],
  { cwd: root, env, encoding: "utf8" },
);

if (seed.status !== 0) {
  process.stderr.write(seed.stderr || seed.stdout || "Seed failed\n");
  process.exit(1);
}

fs.writeFileSync(
  path.join(dataDir, "seed-summary.json"),
  seed.stdout,
  { mode: 0o600 },
);

const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
const child = spawn(process.execPath, [nextBin, "start", "-p", port], {
  cwd: root,
  env,
  stdio: "inherit",
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (child.exitCode === null && child.signalCode === null) {
    child.kill(signal);
  }
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => shutdown(signal));
}

child.on("exit", (code, signal) => {
  process.exit(code ?? (signal ? 0 : 1));
});

child.on("error", (error) => {
  process.stderr.write(`Failed to start app server: ${error.message}\n`);
  process.exit(1);
});
