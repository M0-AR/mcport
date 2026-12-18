import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  serverExternalPackages: [
    "better-sqlite3",
    "better-auth",
    "@modelcontextprotocol/server",
    "@modelcontextprotocol/client",
    "@modelcontextprotocol/node",
  ],
  output: "standalone",
  outputFileTracingIncludes: {
    "/api/preview": ["./preview.html"],
    "/api/docs-assets/*": ["./docs/assets/**/*"],
  },
  outputFileTracingExcludes: {
    "/*": ["./data/**/*", "./.e2e-data/**/*"],
    "next-server": ["./data/**/*", "./.e2e-data/**/*"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'self' https://m0-ar.github.io",
          },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      { source: "/preview.html", destination: "/api/preview" },
      {
        source: "/docs/assets/:path*",
        destination: "/api/docs-assets/:path*",
      },
    ];
  },
};

export default nextConfig;
