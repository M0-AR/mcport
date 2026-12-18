export type CatalogCategory =
  | "Productivity"
  | "Developer tools"
  | "Data"
  | "Communication";

export type CatalogTransport = "http" | "stdio";

export type CatalogEntry = {
  id: string;
  name: string;
  description: string;
  provider: string;
  category: CatalogCategory;
  official: boolean;
  transport: CatalogTransport;
  url?: string;
  command?: string;
  args?: string[];
  requiresOwnApp?: boolean;
  scopes?: string;
};

export const SLACK_SCOPES = [
  "chat:write",
  "canvases:write",
  "search:read.public",
  "search:read.private",
  "search:read.mpim",
  "search:read.im",
  "search:read.files",
  "search:read.users",
  "channels:history",
  "groups:history",
  "mpim:history",
  "im:history",
  "canvases:read",
  "users:read",
  "users:read.email",
].join(" ");

export const CATALOG: CatalogEntry[] = [
  {
    id: "slack",
    name: "Slack",
    description: "Search messages, read channels, and send messages in Slack.",
    provider: "Slack Technologies, LLC (Salesforce)",
    url: "https://mcp.slack.com/mcp",
    category: "Communication",
    official: true,
    transport: "http",
    requiresOwnApp: true,
    scopes: SLACK_SCOPES,
  },
  {
    id: "lazyweb",
    name: "Lazyweb",
    description:
      "Search real app screens, UI flows, and product patterns for design research.",
    provider: "Lazyweb",
    url: "https://www.lazyweb.com/mcp",
    category: "Productivity",
    official: false,
    transport: "http",
  },
  {
    id: "playwright",
    name: "Playwright",
    description:
      "Browser automation for navigating pages, taking screenshots, and testing UI.",
    provider: "Microsoft",
    category: "Developer tools",
    official: false,
    transport: "stdio",
    command: "npx",
    args: ["-y", "@playwright/mcp@latest"],
  },
  {
    id: "filesystem",
    name: "filesystem",
    description:
      "Read, search, and manage files in a directory you explicitly allow.",
    provider: "Model Context Protocol",
    category: "Data",
    official: true,
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem", "/tmp"],
  },
  {
    id: "netlify",
    name: "Netlify",
    description:
      "Create and manage Netlify sites, deploys, and project configuration.",
    provider: "Netlify",
    category: "Developer tools",
    official: true,
    transport: "stdio",
    command: "npx",
    args: ["-y", "@netlify/mcp"],
  },
  {
    id: "github",
    name: "Remote GitHub",
    description:
      "Repositories, issues, and pull requests from GitHub's remote MCP server.",
    provider: "GitHub",
    url: "https://api.githubcopilot.com/mcp/",
    category: "Developer tools",
    official: true,
    transport: "http",
  },
];
