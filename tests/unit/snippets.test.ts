import { describe, expect, it } from "vitest";
import { buildSnippets, gatewayUrl, normalizeBaseUrl } from "@/lib/snippets";

describe("snippet helpers", () => {
  it("normalizes trailing slashes", () => {
    expect(normalizeBaseUrl("https://app.example.com/")).toBe("https://app.example.com");
    expect(normalizeBaseUrl("https://app.example.com///")).toBe("https://app.example.com");
    expect(normalizeBaseUrl("http://localhost:3520")).toBe("http://localhost:3520");
  });

  it("builds the gateway url", () => {
    expect(gatewayUrl("https://app.example.com/")).toBe(
      "https://app.example.com/api/mcp",
    );
  });

  it("builds all four client snippets with gateway url and bearer token", () => {
    const snippets = buildSnippets("https://app.example.com/", "mcport_secret");
    expect(snippets.map((snippet) => snippet.id)).toEqual([
      "claude-code",
      "claude-code-json",
      "cursor",
      "sdk",
    ]);
    for (const snippet of snippets) {
      expect(snippet.code).toContain("https://app.example.com/api/mcp");
      expect(snippet.code).toContain("Bearer mcport_secret");
      expect(snippet.title.length).toBeGreaterThan(0);
      expect(snippet.description.length).toBeGreaterThan(0);
    }
    const claudeJson = JSON.parse(snippets[1].code);
    expect(claudeJson.mcpServers.mcport.type).toBe("http");
    expect(claudeJson.mcpServers.mcport.headers.Authorization).toBe(
      "Bearer mcport_secret",
    );
    const cursorJson = JSON.parse(snippets[2].code);
    expect(cursorJson.mcpServers.mcport.headers.Authorization).toBe(
      "Bearer mcport_secret",
    );
    expect(snippets[3].language).toBe("typescript");
  });
});
