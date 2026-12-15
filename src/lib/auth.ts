import { betterAuth, type BetterAuthOptions } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { getConfig } from "./config";
import { getDb } from "./db";

const cfg = getConfig();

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
  trustedOrigins: [cfg.appUrl, "http://localhost:3000", "http://127.0.0.1:3000"],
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
