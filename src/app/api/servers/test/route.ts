import { requireHubManager } from "@/lib/access";
import { requireApiSession } from "@/lib/api-auth";
import { InputError } from "@/lib/errors";
import { jsonError, readJson } from "@/lib/http";
import { probeServer } from "@/lib/mcp-upstream";

export const runtime = "nodejs";

function readArgs(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new InputError("Arguments must be an array of strings");
  }
  return value.map((item) => {
    if (typeof item !== "string") {
      throw new InputError("Arguments must be an array of strings");
    }
    return item;
  });
}

function readRecord(value: unknown, label: string): Record<string, string> {
  if (value === undefined || value === null) return {};
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new InputError(`${label} must be an object of string values`);
  }
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry !== "string") {
      throw new InputError(`${label} values must be strings`);
    }
    out[key] = entry;
  }
  return out;
}

export async function POST(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    requireHubManager(user.id, hub);
    const body = await readJson(request);
    if (body.transport === "http") {
      if (typeof body.url !== "string" || !body.url.trim()) {
        throw new InputError("URL is required for HTTP servers");
      }
      const result = await probeServer({
        transport: "http",
        url: body.url.trim(),
        headers: readRecord(body.headers, "Headers"),
      });
      return Response.json(result);
    }
    if (typeof body.command !== "string" || !body.command.trim()) {
      throw new InputError("Command is required for stdio servers");
    }
    const result = await probeServer({
      transport: "stdio",
      command: body.command.trim(),
      args: readArgs(body.args),
      env: readRecord(body.env, "Environment variables"),
    });
    return Response.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
