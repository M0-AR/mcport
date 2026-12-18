import { betterAuth, type BetterAuthOptions } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { getConfig } from "./config";
import { getDb } from "./db";

const cfg = getConfig();

function buildTrustedOrigins(appUrl: string): string[] {
  const origins = new Set<string>([appUrl]);
  try {
    const url = new URL(appUrl);
    if (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname.toLowerCase())) {
      for (const host of ["localhost", "127.0.0.1"]) {
        origins.add(`${url.protocol}//${host}${url.port ? `:${url.port}` : ""}`);
      }
    }
  } catch {
    return [appUrl];
  }
  return [...origins];
}

export const authOptions = {
  database: getDb(),
  baseURL: cfg.appUrl,
  secret: cfg.authSecret,
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
  },
  trustedOrigins: buildTrustedOrigins(cfg.appUrl),
  ...(process.env.MCPORT_E2E === "1" ? { rateLimit: { enabled: false } } : {}),
} satisfies BetterAuthOptions;

export const auth = betterAuth(authOptions);

let migrationPromise: Promise<void> | null = null;

export function ensureAuthTables(): Promise<void> {
  if (!migrationPromise) {
    migrationPromise = (async () => {
      const migrations = await getMigrations(authOptions);
      await migrations.runMigrations();
    })().catch((error) => {
      migrationPromise = null;
      throw error;
    });
  }
  return migrationPromise;
}
