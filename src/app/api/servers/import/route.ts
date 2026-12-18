import { requireHubManager } from "@/lib/access";
import { requireApiSession } from "@/lib/api-auth";
import { InputError } from "@/lib/errors";
import { jsonError, readJson } from "@/lib/http";
import { createServer, listServersWithCounts, updateServer } from "@/lib/servers";

export const runtime = "nodejs";

type Candidate = {
  name: string;
  transport: "stdio" | "http";
  command?: string;
  args?: string[];
  url?: string;
  env?: Record<string, string>;
  headers?: Record<string, string>;
  notes?: string | null;
  customInstructions?: string | null;
  oauthClientId?: string | null;
  oauthScopes?: string | null;
  enabled?: boolean;
};

function asRecord(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "string") out[key] = entry;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function asArgs(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const args = value.map(String);
  return args.length > 0 ? args : undefined;
}

function asText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function fromExport(value: Record<string, unknown>): Candidate | null {
  const name = asText(value.name);
  if (!name) return null;
  const transport = value.transport === "http" ? "http" : "stdio";
  if (transport === "http") {
    const url = asText(value.url);
    if (!url) return null;
    return {
      name,
      transport,
      url,
      headers: asRecord(value.headers),
      oauthClientId: asText(value.oauthClientId),
      oauthScopes: asText(value.oauthScopes),
      notes: typeof value.notes === "string" ? value.notes : null,
      customInstructions:
        typeof value.customInstructions === "string"
          ? value.customInstructions
          : null,
      enabled: value.enabled !== false,
    };
  }
  const command = asText(value.command);
  if (!command) return null;
  return {
    name,
    transport,
    command,
    args: asArgs(value.args),
    env: asRecord(value.env),
    notes: typeof value.notes === "string" ? value.notes : null,
    customInstructions:
      typeof value.customInstructions === "string"
        ? value.customInstructions
        : null,
    enabled: value.enabled !== false,
  };
}

function fromMcpServers(value: Record<string, unknown>): Candidate[] {
  const out: Candidate[] = [];
  for (const [name, raw] of Object.entries(value)) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const entry = raw as Record<string, unknown>;
    const url = asText(entry.url);
    if (url) {
      out.push({
        name,
        transport: "http",
        url,
        headers: asRecord(entry.headers),
      });
      continue;
    }
    const command = asText(entry.command);
    if (command) {
      out.push({
        name,
        transport: "stdio",
        command,
        args: asArgs(entry.args),
        env: asRecord(entry.env),
      });
    }
  }
  return out;
}

export async function POST(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    requireHubManager(user.id, hub);
    const body = await readJson(request);

    let candidates: Candidate[] = [];
    if (Array.isArray(body.servers)) {
      candidates = body.servers
        .filter(
          (item): item is Record<string, unknown> =>
            Boolean(item) && typeof item === "object" && !Array.isArray(item),
        )
        .map(fromExport)
        .filter((item): item is Candidate => item !== null);
    } else if (
      body.mcpServers &&
      typeof body.mcpServers === "object" &&
      !Array.isArray(body.mcpServers)
    ) {
      candidates = fromMcpServers(body.mcpServers as Record<string, unknown>);
    } else {
      throw new InputError(
        "Import expects a MCPort export with a servers array or a Claude-style mcpServers object",
      );
    }

    if (candidates.length === 0) {
      throw new InputError("No servers found in the import file");
    }

    const existingNames = new Set(
      listServersWithCounts(hub.id).map((server) => server.name.toLowerCase()),
    );
    const failed: Array<{ name: string; error: string }> = [];
    let added = 0;

    for (const candidate of candidates) {
      const key = candidate.name.toLowerCase();
      if (existingNames.has(key)) {
        failed.push({ name: candidate.name, error: "A server with that name already exists" });
        continue;
      }
      try {
        const created = await createServer(hub.id, candidate);
        if (candidate.enabled === false) {
          await updateServer(hub.id, created.id, { enabled: false });
        }
        existingNames.add(key);
        added += 1;
      } catch (error) {
        failed.push({
          name: candidate.name,
          error: error instanceof Error ? error.message : "Import failed",
        });
      }
    }

    return Response.json({ added, failed }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
