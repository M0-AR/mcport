import { describe, expect, it } from "vitest";
import { PROVIDERS, isProviderId, providerName } from "@/lib/provider-meta";

describe("provider metadata", () => {
  it("exposes the three supported providers", () => {
    expect(PROVIDERS.map((provider) => provider.id)).toEqual([
      "anthropic",
      "openai",
      "google",
    ]);
  });

  it("validates provider ids", () => {
    expect(isProviderId("anthropic")).toBe(true);
    expect(isProviderId("openai")).toBe(true);
    expect(isProviderId("google")).toBe(true);
    expect(isProviderId("azure")).toBe(false);
    expect(isProviderId("")).toBe(false);
    expect(isProviderId(null)).toBe(false);
    expect(isProviderId(42)).toBe(false);
  });

  it("resolves display names", () => {
    expect(providerName("anthropic")).toBe("Anthropic");
    expect(providerName("openai")).toBe("OpenAI");
    expect(providerName("google")).toBe("Google");
  });
});
