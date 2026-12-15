import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

type AppConfig = {
  dataDir: string;
  masterKey: Buffer;
  authSecret: string;
  appUrl: string;
};

const store = globalThis as unknown as { __mcportConfig?: AppConfig };

function readOrCreateSecret(file: string, bytes: number): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) {
    const value = fs.readFileSync(file, "utf8").trim();
    if (value) return value;
  }
  const value = crypto.randomBytes(bytes).toString("hex");
  fs.writeFileSync(file, `${value}\n`, { mode: 0o600 });
  return value;
}

export function getDataDir(): string {
  const dir = process.env.MCPORT_DATA_DIR || path.join(process.cwd(), "data");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getConfig(): AppConfig {
  if (store.__mcportConfig) return store.__mcportConfig;

  const dataDir = getDataDir();
  const masterRaw =
    process.env.MCPORT_SECRET?.trim() ||
    readOrCreateSecret(path.join(dataDir, "master.key"), 32);
  const masterKey = crypto.createHash("sha256").update(masterRaw).digest();
  const authSecret =
    process.env.BETTER_AUTH_SECRET?.trim() ||
    readOrCreateSecret(path.join(dataDir, "auth.secret"), 32);
  const appUrl = (
    process.env.APP_URL ||
    process.env.BETTER_AUTH_URL ||
    "http://localhost:3000"
  ).replace(/\/$/, "");

  const config: AppConfig = { dataDir, masterKey, authSecret, appUrl };
  store.__mcportConfig = config;
  return config;
}
