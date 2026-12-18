import { accessibleServerIds } from "@/lib/access";
import { requireApiSession } from "@/lib/api-auth";
import { InputError } from "@/lib/errors";
import {
  executeToolCall,
  exposedToolName,
  listToolBindings,
  toolInputSchema,
} from "@/lib/gateway";
import { jsonError, readJson } from "@/lib/http";
import { runChat, type ChatMessage } from "@/lib/llm";
import { isProviderId } from "@/lib/provider-meta";
import { getProviderSecret } from "@/lib/providers";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { user, hub } = await requireApiSession();
    const body = await readJson(request);

    if (!isProviderId(body.provider)) throw new InputError("Unknown provider");
    const model = typeof body.model === "string" ? body.model.trim() : "";
    if (!model) throw new InputError("model is required");

    if (!Array.isArray(body.messages) || body.messages.length === 0) {
      throw new InputError("messages are required");
    }
    const messages: ChatMessage[] = body.messages.map((entry) => {
      const item = entry as Record<string, unknown>;
      if (
        !item ||
        typeof item !== "object" ||
        (item.role !== "user" && item.role !== "assistant") ||
        typeof item.content !== "string"
      ) {
        throw new InputError("Each message needs a user or assistant role and text content");
      }
      return { role: item.role, content: item.content };
    });

    const temperature =
      typeof body.temperature === "number"
        ? Math.min(Math.max(body.temperature, 0), 2)
        : 0.7;
    const maxTokens =
      typeof body.maxTokens === "number"
        ? Math.min(Math.max(Math.round(body.maxTokens), 1), 8192)
        : 2048;

    const apiKey = getProviderSecret(hub.id, body.provider);
    if (!apiKey) {
      throw new InputError("Add an API key for this provider first");
    }

    const selected = Array.isArray(body.serverIds)
      ? body.serverIds.filter(
          (value): value is string => typeof value === "string",
        )
      : null;
    const bindings = listToolBindings(
      hub.id,
      accessibleServerIds(user.id, hub),
    )
      .filter(({ tool, server }) => tool.enabled && server.enabled)
      .filter(({ server }) =>
        selected ? selected.includes(server.id) : true,
      )
      .slice(0, 64);
    const byName = new Map(
      bindings.map(({ tool, server }) => [
        exposedToolName(server.slug, tool.name),
        { tool, server },
      ]),
    );
    const tools = bindings.map(({ tool, server }) => ({
      name: exposedToolName(server.slug, tool.name),
      description: tool.description ?? "",
      schema: toolInputSchema(tool),
    }));

    const result = await runChat({
      provider: body.provider,
      apiKey,
      model,
      messages,
      temperature,
      maxTokens,
      tools,
      execute: async (name, args) => {
        const binding = byName.get(name);
        if (!binding) {
          return { text: `Unknown tool: ${name}`, isError: true };
        }
        const call = await executeToolCall({
          hubId: hub.id,
          server: binding.server,
          tool: binding.tool,
          args,
          source: "playground",
          exposedName: name,
        });
        const content = Array.isArray(call.content) ? call.content : [];
        const text = content
          .map((part) =>
            "text" in part && typeof part.text === "string"
              ? part.text
              : JSON.stringify(part),
          )
          .join("\n")
          .trim();
        return {
          text: text || JSON.stringify(call.structuredContent ?? call),
          isError: Boolean(call.isError),
        };
      },
    });

    return Response.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
