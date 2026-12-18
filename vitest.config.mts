import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    setupFiles: ["tests/unit/setup.ts"],
    pool: "forks",
    testTimeout: 15_000,
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "text", "html"],
      include: ["src/lib/**/*.ts"],
      exclude: [
        "src/lib/auth.ts",
        "src/lib/session.ts",
        "src/lib/api-auth.ts",
        "src/lib/mcp-upstream.ts",
        "src/lib/llm.ts",
        "src/lib/discovery.ts",
        "src/lib/providers.ts",
        "src/lib/catalog.ts",
      ],
    },
  },
});
