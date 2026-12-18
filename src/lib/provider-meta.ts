export const PROVIDERS = [
  {
    id: "anthropic",
    name: "Anthropic",
    description: "Claude models for the MCP playground.",
  },
  {
    id: "openai",
    name: "OpenAI",
    description: "GPT models for the MCP playground.",
  },
  {
    id: "google",
    name: "Google",
    description: "Gemini models for the MCP playground.",
  },
] as const;

export type ProviderId = (typeof PROVIDERS)[number]["id"];

export function isProviderId(value: unknown): value is ProviderId {
  return PROVIDERS.some((provider) => provider.id === value);
}

export function providerName(id: ProviderId): string {
  return PROVIDERS.find((provider) => provider.id === id)?.name ?? id;
}
