import { toNextJsHandler } from "better-auth/next-js";
import { auth, ensureAuthTables } from "@/lib/auth";

const handlers = toNextJsHandler(auth);

export async function GET(request: Request) {
  await ensureAuthTables();
  return handlers.GET(request);
}

export async function POST(request: Request) {
  await ensureAuthTables();
  return handlers.POST(request);
}
