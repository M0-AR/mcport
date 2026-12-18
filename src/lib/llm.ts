import { InputError } from "@/lib/errors";
import type { ProviderId } from "@/lib/provider-meta";

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type ToolDefinition = {
  name: string;
  description: string;
  schema: unknown;
};

export type LlmToolCall = {
  id: string;
  name: string;
  arguments: unknown;
};

export type ChatUsage = {
  input: number;
  output: number;
};

export type LlmTurn =
  | {
      role: "assistant";
      content: string;
      toolCalls: LlmToolCall[];
      usage: ChatUsage;
    }
  | {
      role: "tool";
      callId: string;
      name: string;
      content: string;
      durationMs: number;
      isError: boolean;
    };

export type ExecuteTool = (
  name: string,
  args: Record<string, unknown>,
) => Promise<{ text: string; isError: boolean }>;

const MAX_ROUNDS = 6;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

async function providerFetch(
  provider: string,
  url: string,
  init: RequestInit,
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new InputError(`Could not reach ${provider}`);
  }
  const text = await response.text();
  let data: Record<string, unknown> | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = null;
    }
  }
  if (!response.ok) {
    const error = asRecord(data?.error);
    const message =
      typeof error.message === "string"
        ? error.message
        : typeof data?.message === "string"
          ? data.message
          : `${provider} request failed (${response.status})`;
    throw new InputError(message);
  }
  return data ?? {};
}

function usageOf(
  input: unknown,
  output: unknown,
): ChatUsage {
  return {
    input: typeof input === "number" ? input : 0,
    output: typeof output === "number" ? output : 0,
  };
}

function anthropicBaseUrl(): string {
  return (process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com").replace(
    /\/+$/,
    "",
  );
}

async function callAnthropic(options: {
  apiKey: string;
  model: string;
  messages: Array<Record<string, unknown>>;
  tools: ToolDefinition[];
  temperature: number;
  maxTokens: number;
}) {
  const body: Record<string, unknown> = {
    model: options.model,
    max_tokens: options.maxTokens,
    temperature: options.temperature,
    messages: options.messages,
  };
  if (options.tools.length > 0) {
    body.tools = options.tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      input_schema: tool.schema,
    }));
  }
  const data = await providerFetch(
    "Anthropic",
    `${anthropicBaseUrl()}/v1/messages`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": options.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
    },
  );
  const content = Array.isArray(data.content)
    ? (data.content as Array<Record<string, unknown>>)
    : [];
  const text = content
    .filter((block) => block.type === "text" && typeof block.text === "string")
    .map((block) => block.text as string)
    .join("\n");
  const calls: LlmToolCall[] = content
    .filter(
      (block) => block.type === "tool_use" && typeof block.name === "string",
    )
    .map((block) => ({
      id: String(block.id ?? ""),
      name: block.name as string,
      arguments: block.input ?? {},
    }));
  const usage = asRecord(data.usage);
  return {
    raw: content,
    text,
    calls,
    usage: usageOf(usage.input_tokens, usage.output_tokens),
  };
}

async function callOpenAI(options: {
  apiKey: string;
  model: string;
  messages: Array<Record<string, unknown>>;
  tools: ToolDefinition[];
  temperature: number;
  maxTokens: number;
}) {
  const reasoning = /^(gpt-5|o[1-9])/i.test(options.model);
  const body: Record<string, unknown> = {
    model: options.model,
    messages: options.messages,
  };
  if (!reasoning) body.temperature = options.temperature;
  if (options.tools.length > 0) {
    body.tools = options.tools.map((tool) => ({
      type: "function",
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.schema,
      },
    }));
    body.tool_choice = "auto";
  }
  if (reasoning) body.max_completion_tokens = options.maxTokens;
  else body.max_tokens = options.maxTokens;
  const data = await providerFetch(
    "OpenAI",
    "https://api.openai.com/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${options.apiKey}`,
      },
      body: JSON.stringify(body),
    },
  );
  const choice = Array.isArray(data.choices)
    ? asRecord((data.choices as unknown[])[0])
    : {};
  const message = asRecord(choice.message);
  const content = typeof message.content === "string" ? message.content : "";
  const rawCalls = Array.isArray(message.tool_calls)
    ? (message.tool_calls as Array<Record<string, unknown>>)
    : [];
  const calls: LlmToolCall[] = rawCalls
    .filter((call) => call.type === "function")
    .map((call) => {
      const fn = asRecord(call.function);
      let parsed: unknown = {};
      if (typeof fn.arguments === "string") {
        try {
          parsed = JSON.parse(fn.arguments);
        } catch {
          parsed = { raw: fn.arguments };
        }
      }
      return {
        id: String(call.id ?? ""),
        name: String(fn.name ?? ""),
        arguments: parsed,
      };
    });
  const usage = asRecord(data.usage);
  return {
    message,
    text: content,
    calls,
    usage: usageOf(usage.prompt_tokens, usage.completion_tokens),
  };
}

function toGoogleSchema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toGoogleSchema);
  if (!value || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (key === "$schema" || key === "additionalProperties") continue;
    if (key === "type") {
      out.type = Array.isArray(entry)
        ? entry.map((item) =>
            typeof item === "string" ? item.toUpperCase() : item,
          )
        : typeof entry === "string"
          ? entry.toUpperCase()
          : entry;
      continue;
    }
    out[key] = toGoogleSchema(entry);
  }
  return out;
}

async function callGoogle(options: {
  apiKey: string;
  model: string;
  contents: Array<Record<string, unknown>>;
  tools: ToolDefinition[];
  temperature: number;
  maxTokens: number;
  round: number;
}) {
  const model = options.model.replace(/^models\//, "");
  const body: Record<string, unknown> = {
    contents: options.contents,
    generationConfig: {
      temperature: options.temperature,
      maxOutputTokens: options.maxTokens,
    },
  };
  if (options.tools.length > 0) {
    body.tools = [
      {
        functionDeclarations: options.tools.map((tool) => ({
          name: tool.name,
          description: tool.description,
          parameters: toGoogleSchema(tool.schema),
        })),
      },
    ];
  }
  const data = await providerFetch(
    "Google",
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": options.apiKey,
      },
      body: JSON.stringify(body),
    },
  );
  const candidate = Array.isArray(data.candidates)
    ? asRecord((data.candidates as unknown[])[0])
    : {};
  const content = asRecord(candidate.content);
  const parts = Array.isArray(content.parts)
    ? (content.parts as Array<Record<string, unknown>>)
    : [];
  const text = parts
    .filter((part) => typeof part.text === "string")
    .map((part) => part.text as string)
    .join("\n");
  const calls: LlmToolCall[] = [];
  parts.forEach((part, index) => {
    const call = asRecord(part.functionCall);
    if (typeof call.name === "string") {
      calls.push({
        id:
          typeof call.id === "string"
            ? call.id
            : `call_${options.round}_${index}`,
        name: call.name,
        arguments: call.args ?? {},
      });
    }
  });
  const usage = asRecord(data.usageMetadata);
  return {
    parts,
    text,
    calls,
    usage: usageOf(usage.promptTokenCount, usage.candidatesTokenCount),
  };
}

async function executeSafely(
  execute: ExecuteTool,
  call: LlmToolCall,
): Promise<{ text: string; isError: boolean; durationMs: number }> {
  const startedAt = Date.now();
  try {
    const result = await execute(call.name, asRecord(call.arguments));
    return {
      text: result.text,
      isError: result.isError,
      durationMs: Date.now() - startedAt,
    };
  } catch (error) {
    return {
      text: error instanceof Error ? error.message : "Tool call failed",
      isError: true,
      durationMs: Date.now() - startedAt,
    };
  }
}

export async function listProviderModels(
  provider: ProviderId,
  apiKey: string,
): Promise<string[]> {
  if (provider === "anthropic") {
    const data = await providerFetch(
      "Anthropic",
      `${anthropicBaseUrl()}/v1/models?limit=20`,
      {
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
      },
    );
    const models = Array.isArray(data.data) ? (data.data as unknown[]) : [];
    return models
      .map((entry) => asRecord(entry))
      .map((entry) => (typeof entry.id === "string" ? entry.id : ""))
      .filter(Boolean);
  }
  if (provider === "openai") {
    const data = await providerFetch(
      "OpenAI",
      "https://api.openai.com/v1/models",
      { headers: { authorization: `Bearer ${apiKey}` } },
    );
    const models = Array.isArray(data.data) ? (data.data as unknown[]) : [];
    const skip =
      /(embedding|moderation|audio|realtime|transcribe|tts|whisper|dall-e|image|sora|codex)/i;
    return models
      .map((entry) => asRecord(entry))
      .map((entry) => (typeof entry.id === "string" ? entry.id : ""))
      .filter(
        (id) => /^(gpt-|chatgpt-|o[1-9])/i.test(id) && !skip.test(id),
      )
      .slice(0, 25);
  }
  const data = await providerFetch(
    "Google",
    "https://generativelanguage.googleapis.com/v1beta/models?pageSize=50",
    { headers: { "x-goog-api-key": apiKey } },
  );
  const models = Array.isArray(data.models) ? (data.models as unknown[]) : [];
  return models
    .map((entry) => asRecord(entry))
    .filter(
      (entry) =>
        Array.isArray(entry.supportedGenerationMethods) &&
        (entry.supportedGenerationMethods as unknown[]).includes(
          "generateContent",
        ),
    )
    .map((entry) =>
      typeof entry.name === "string"
        ? entry.name.replace(/^models\//, "")
        : "",
    )
    .filter((id) => id.startsWith("gemini"))
    .slice(0, 25);
}

export async function runChat(options: {
  provider: ProviderId;
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  temperature: number;
  maxTokens: number;
  tools: ToolDefinition[];
  execute: ExecuteTool;
}): Promise<{ turns: LlmTurn[]; usage: ChatUsage }> {
  const turns: LlmTurn[] = [];
  const usage: ChatUsage = { input: 0, output: 0 };

  if (options.provider === "anthropic") {
    const messages: Array<Record<string, unknown>> = options.messages.map(
      (message) => ({ role: message.role, content: message.content }),
    );
    for (let round = 0; round < MAX_ROUNDS; round += 1) {
      const result = await callAnthropic({
        apiKey: options.apiKey,
        model: options.model,
        messages,
        tools: options.tools,
        temperature: options.temperature,
        maxTokens: options.maxTokens,
      });
      usage.input += result.usage.input;
      usage.output += result.usage.output;
      turns.push({
        role: "assistant",
        content: result.text,
        toolCalls: result.calls,
        usage: result.usage,
      });
      if (result.calls.length === 0) break;
      messages.push({ role: "assistant", content: result.raw });
      const blocks: Array<Record<string, unknown>> = [];
      for (const call of result.calls) {
        const outcome = await executeSafely(options.execute, call);
        turns.push({
          role: "tool",
          callId: call.id,
          name: call.name,
          content: outcome.text,
          durationMs: outcome.durationMs,
          isError: outcome.isError,
        });
        blocks.push({
          type: "tool_result",
          tool_use_id: call.id,
          content: outcome.text,
          is_error: outcome.isError || undefined,
        });
      }
      messages.push({ role: "user", content: blocks });
    }
    return { turns, usage };
  }

  if (options.provider === "openai") {
    const messages: Array<Record<string, unknown>> = options.messages.map(
      (message) => ({ role: message.role, content: message.content }),
    );
    for (let round = 0; round < MAX_ROUNDS; round += 1) {
      const result = await callOpenAI({
        apiKey: options.apiKey,
        model: options.model,
        messages,
        tools: options.tools,
        temperature: options.temperature,
        maxTokens: options.maxTokens,
      });
      usage.input += result.usage.input;
      usage.output += result.usage.output;
      turns.push({
        role: "assistant",
        content: result.text,
        toolCalls: result.calls,
        usage: result.usage,
      });
      if (result.calls.length === 0) break;
      messages.push({
        role: "assistant",
        content: result.message.content ?? null,
        tool_calls: result.message.tool_calls,
      });
      for (const call of result.calls) {
        const outcome = await executeSafely(options.execute, call);
        turns.push({
          role: "tool",
          callId: call.id,
          name: call.name,
          content: outcome.text,
          durationMs: outcome.durationMs,
          isError: outcome.isError,
        });
        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: outcome.text,
        });
      }
    }
    return { turns, usage };
  }

  const contents: Array<Record<string, unknown>> = options.messages.map(
    (message) => ({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: message.content }],
    }),
  );
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const result = await callGoogle({
      apiKey: options.apiKey,
      model: options.model,
      contents,
      tools: options.tools,
      temperature: options.temperature,
      maxTokens: options.maxTokens,
      round,
    });
    usage.input += result.usage.input;
    usage.output += result.usage.output;
    turns.push({
      role: "assistant",
      content: result.text,
      toolCalls: result.calls,
      usage: result.usage,
    });
    if (result.calls.length === 0) break;
    contents.push({ role: "model", parts: result.parts });
    const parts: Array<Record<string, unknown>> = [];
    for (const call of result.calls) {
      const outcome = await executeSafely(options.execute, call);
      turns.push({
        role: "tool",
        callId: call.id,
        name: call.name,
        content: outcome.text,
        durationMs: outcome.durationMs,
        isError: outcome.isError,
      });
      parts.push({
        functionResponse: {
          name: call.name,
          id: call.id,
          response: { result: outcome.text },
        },
      });
    }
    contents.push({ role: "user", parts });
  }
  return { turns, usage };
}
