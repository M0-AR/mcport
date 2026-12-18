import crypto from "node:crypto";
import path from "node:path";
import { hashPassword } from "better-auth/crypto";
import { SLACK_SCOPES } from "../src/lib/catalog";
import { encryptJson, sha256Hex, stableStringify } from "../src/lib/crypto";

type SummaryMode = "text" | "json";

function usage(): string {
  return [
    "Usage: tsx scripts/seed.ts [options]",
    "",
    "Options:",
    "  --data-dir <dir>     Data directory (default: MCPORT_DATA_DIR or ./data)",
    "  --anchor <iso-date>  Anchor timestamp for relative dates (default: now)",
    "  --summary <mode>     Output format: text or json (default: text)",
    "  --help               Show this help",
  ].join("\n");
}

function parseArgs(argv: string[]): {
  dataDir: string;
  anchor: number;
  summary: SummaryMode;
} {
  let dataDir = process.env.MCPORT_DATA_DIR || path.join(process.cwd(), "data");
  let anchorRaw = "";
  let summary: SummaryMode = "text";

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      process.stdout.write(`${usage()}\n`);
      process.exit(0);
    }
    const readValue = (name: string): string | null => {
      if (arg === name) {
        const value = argv[index + 1];
        if (!value) throw new Error(`${name} requires a value`);
        index += 1;
        return value;
      }
      if (arg.startsWith(`${name}=`)) return arg.slice(name.length + 1);
      return null;
    };
    const dir = readValue("--data-dir");
    if (dir !== null) {
      dataDir = dir;
      continue;
    }
    const anchor = readValue("--anchor");
    if (anchor !== null) {
      anchorRaw = anchor;
      continue;
    }
    const mode = readValue("--summary");
    if (mode !== null) {
      if (mode !== "text" && mode !== "json") {
        throw new Error("--summary must be text or json");
      }
      summary = mode;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  let anchor = Date.now();
  if (anchorRaw) {
    const parsed = Date.parse(anchorRaw);
    if (Number.isNaN(parsed)) {
      throw new Error(`Invalid --anchor value: ${anchorRaw}`);
    }
    anchor = parsed;
  }

  return { dataDir: path.resolve(dataDir), anchor, summary };
}

const args = parseArgs(process.argv.slice(2));

const PASSWORD = "DemoPass!2026";
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

function at(daysAgo: number, extraMs = 0): number {
  return args.anchor - Math.round(daysAgo * DAY) - extraMs;
}

function daysFromAnchor(days: number): number {
  return args.anchor + Math.round(days * DAY);
}

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return base || "server";
}

function apiKeyRaw(id: string): string {
  const digest = crypto.createHash("sha256").update(`mcport-seed-key:${id}`).digest();
  return `mcport_${digest.toString("base64url")}`;
}

function base64(value: string): string {
  return Buffer.from(value, "utf8").toString("base64");
}

type ToolInput = {
  id: string;
  name: string;
  description: string | null;
  inputSchema: Record<string, unknown>;
  annotations?: Record<string, unknown> | null;
};

function toolRow(
  serverId: string,
  tool: ToolInput,
  timestamp: number,
  overrides: { enabled?: number; changed?: number } = {},
) {
  const annotations = tool.annotations ?? null;
  const hash = sha256Hex(
    stableStringify({
      name: tool.name,
      title: null,
      description: tool.description,
      inputSchema: tool.inputSchema,
      annotations,
    }),
  );
  return {
    id: tool.id,
    serverId,
    name: tool.name,
    description: tool.description,
    inputSchemaJson: JSON.stringify(tool.inputSchema),
    annotationsJson: annotations ? JSON.stringify(annotations) : null,
    hash,
    enabled: overrides.enabled ?? 1,
    changed: overrides.changed ?? 0,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function objectSchema(
  properties: Record<string, Record<string, unknown>>,
  required: string[] = [],
): Record<string, unknown> {
  return {
    type: "object",
    properties,
    ...(required.length > 0 ? { required } : {}),
  };
}

const USERS = [
  { id: "demo-user-owner", name: "Maya Chen", email: "owner@demo.mcport.dev" },
  { id: "demo-user-admin", name: "Jonas Weber", email: "admin@demo.mcport.dev" },
  { id: "demo-user-member", name: "Priya Shah", email: "member@demo.mcport.dev" },
  { id: "demo-user-analyst", name: "Liam Okafor", email: "analyst@demo.mcport.dev" },
  { id: "demo-user-outsider", name: "Sofia Rossi", email: "outsider@demo.mcport.dev" },
];

const HUB_ACME = "demo-hub-acme";
const HUB_SANDBOX = "demo-hub-sandbox";
const HUB_OUTSIDER = "demo-hub-outsider";

const HUBS = [
  { id: HUB_ACME, userId: "demo-user-owner", name: "Acme Labs", createdAt: at(30) },
  { id: HUB_SANDBOX, userId: "demo-user-owner", name: "Sandbox", createdAt: at(20) },
  {
    id: HUB_OUTSIDER,
    userId: "demo-user-outsider",
    name: "Sofia's Workspace",
    createdAt: at(15),
  },
];

const MEMBERS: Array<{
  id: string;
  hubId: string;
  userId: string;
  role: "owner" | "admin" | "member";
  createdAt: number;
}> = [
  { id: "demo-member-acme-owner", hubId: HUB_ACME, userId: "demo-user-owner", role: "owner", createdAt: at(30) },
  { id: "demo-member-acme-admin", hubId: HUB_ACME, userId: "demo-user-admin", role: "admin", createdAt: at(29) },
  { id: "demo-member-acme-member", hubId: HUB_ACME, userId: "demo-user-member", role: "member", createdAt: at(28) },
  { id: "demo-member-acme-analyst", hubId: HUB_ACME, userId: "demo-user-analyst", role: "member", createdAt: at(25) },
  { id: "demo-member-sandbox-owner", hubId: HUB_SANDBOX, userId: "demo-user-owner", role: "owner", createdAt: at(20) },
  { id: "demo-member-sandbox-admin", hubId: HUB_SANDBOX, userId: "demo-user-admin", role: "admin", createdAt: at(19) },
  { id: "demo-member-sandbox-member", hubId: HUB_SANDBOX, userId: "demo-user-member", role: "member", createdAt: at(18) },
  { id: "demo-member-outsider-owner", hubId: HUB_OUTSIDER, userId: "demo-user-outsider", role: "owner", createdAt: at(15) },
];

type ServerSeed = {
  id: string;
  hubId: string;
  name: string;
  description: string;
  catalogId: string | null;
  transport: "stdio" | "http";
  command?: string;
  args?: string[];
  url?: string;
  env?: Record<string, string>;
  headers?: Record<string, string>;
  oauthClientId?: string;
  oauthClientSecret?: string;
  oauthScopes?: string;
  oauthClientInfo?: Record<string, unknown>;
  oauthToken?: Record<string, unknown>;
  notes?: string;
  customInstructions?: string;
  enabled?: number;
  lastError?: string | null;
  lastDiscoveredAt?: number | null;
  createdAt: number;
  updatedAt: number;
};

const SERVERS: ServerSeed[] = [
  {
    id: "demo-srv-github",
    hubId: HUB_ACME,
    name: "GitHub",
    description: "GitHub repositories, issues, and pull requests.",
    catalogId: "github",
    transport: "http",
    url: "https://api.githubcopilot.com/mcp/",
    headers: { Authorization: "Bearer ghp_demo_seed_github_token" },
    notes: "Primary engineering workspace.",
    customInstructions:
      "Prefer concise issue titles and always include reproduction steps.",
    createdAt: at(28),
    updatedAt: at(1),
    lastDiscoveredAt: at(1),
  },
  {
    id: "demo-srv-linear",
    hubId: HUB_ACME,
    name: "Linear",
    description: "Track issues and projects in Linear.",
    catalogId: null,
    transport: "http",
    url: "https://mcp.linear.app/mcp",
    notes: "Used by product and engineering for sprint planning.",
    createdAt: at(26),
    updatedAt: at(3),
    lastDiscoveredAt: at(2),
  },
  {
    id: "demo-srv-filesystem",
    hubId: HUB_ACME,
    name: "Filesystem",
    description: "Read and search files in the Acme workspace.",
    catalogId: "filesystem",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem", "/workspace"],
    env: { ALLOWED_ROOT: "/workspace" },
    notes: "Mounts a read-only workspace snapshot.",
    createdAt: at(24),
    updatedAt: at(4),
    lastDiscoveredAt: at(4),
  },
  {
    id: "demo-srv-postgres",
    hubId: HUB_ACME,
    name: "Postgres",
    description: "Read-only queries against the Acme analytics replica.",
    catalogId: null,
    transport: "stdio",
    command: "npx",
    args: [
      "-y",
      "@modelcontextprotocol/server-postgres",
      "postgresql://demo:demo@localhost:5432/acme",
    ],
    env: { DATABASE_URL: "postgresql://demo:demo@localhost:5432/acme" },
    notes: "Point at the read replica only.",
    customInstructions: "Never run writes. Limit results to 100 rows.",
    createdAt: at(22),
    updatedAt: at(5),
    lastDiscoveredAt: at(5),
  },
  {
    id: "demo-srv-slack",
    hubId: HUB_ACME,
    name: "Slack",
    description: "Search messages, read channels, and send messages in Slack.",
    catalogId: "slack",
    transport: "http",
    url: "https://mcp.slack.com/mcp",
    oauthClientId: "demo-slack-client-id",
    oauthClientSecret: "demo-slack-client-secret",
    oauthScopes: SLACK_SCOPES,
    oauthClientInfo: {
      client_id: "demo-slack-client-id",
      client_secret: "demo-slack-client-secret",
    },
    oauthToken: {
      access_token: "xoxb-demo-seed-slack-token",
      token_type: "Bearer",
      refresh_token: "xoxe-demo-seed-slack-refresh",
      expires_in: 3600,
      scope: SLACK_SCOPES,
    },
    notes: "Connected with the Acme Slack app.",
    createdAt: at(18),
    updatedAt: at(2),
    lastDiscoveredAt: at(2),
  },
  {
    id: "demo-srv-broken",
    hubId: HUB_ACME,
    name: "Broken legacy server",
    description: "Legacy internal server kept for reference.",
    catalogId: null,
    transport: "stdio",
    command: "node",
    args: ["legacy-server.js"],
    enabled: 1,
    lastError: "spawn legacy-server.js ENOENT",
    createdAt: at(12),
    updatedAt: at(6),
    lastDiscoveredAt: null,
  },
  {
    id: "demo-srv-staging",
    hubId: HUB_ACME,
    name: "Staging",
    description: "Staging deployment controls (paused).",
    catalogId: null,
    transport: "http",
    url: "https://staging.example.com/mcp",
    enabled: 0,
    createdAt: at(10),
    updatedAt: at(7),
    lastDiscoveredAt: at(8),
  },
  {
    id: "demo-srv-playwright",
    hubId: HUB_SANDBOX,
    name: "Playwright",
    description: "Browser automation for navigating pages and taking screenshots.",
    catalogId: "playwright",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@playwright/mcp@latest"],
    notes: "Experimental browser tooling for the Sandbox hub.",
    createdAt: at(19),
    updatedAt: at(9),
    lastDiscoveredAt: at(9),
  },
  {
    id: "demo-srv-sandbox-echo",
    hubId: HUB_SANDBOX,
    name: "Sandbox Echo",
    description: "Tiny local test server for experiments.",
    catalogId: null,
    transport: "stdio",
    command: "node",
    args: ["-e", "console.log('sandbox echo')"],
    env: { SANDBOX_MODE: "1" },
    createdAt: at(17),
    updatedAt: at(8),
    lastDiscoveredAt: at(8),
  },
  {
    id: "demo-srv-personal-notes",
    hubId: HUB_OUTSIDER,
    name: "Personal Notes",
    description: "Notes server for Sofia's private workspace.",
    catalogId: null,
    transport: "stdio",
    command: "node",
    args: ["notes-server.js"],
    enabled: 1,
    lastError: "spawn notes-server.js ENOENT",
    createdAt: at(14),
    updatedAt: at(14),
    lastDiscoveredAt: null,
  },
];

const TOOLS: Array<{
  serverId: string;
  tool: ToolInput;
  overrides?: { enabled?: number; changed?: number };
}> = [
  {
    serverId: "demo-srv-github",
    tool: {
      id: "demo-tool-github-search",
      name: "search_repositories",
      description: "Search GitHub repositories by keyword.",
      inputSchema: objectSchema(
        {
          query: { type: "string", description: "Search query" },
          limit: { type: "number", default: 10 },
        },
        ["query"],
      ),
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
  },
  {
    serverId: "demo-srv-github",
    tool: {
      id: "demo-tool-github-create-issue",
      name: "create_issue",
      description: "Create a new issue in a repository.",
      inputSchema: objectSchema(
        {
          repo: { type: "string" },
          title: { type: "string" },
          body: { type: "string" },
          labels: { type: "array", items: { type: "string" } },
        },
        ["repo", "title"],
      ),
      annotations: { openWorldHint: true },
    },
  },
  {
    serverId: "demo-srv-github",
    tool: {
      id: "demo-tool-github-list-prs",
      name: "list_pull_requests",
      description: "List pull requests for a repository.",
      inputSchema: objectSchema(
        {
          repo: { type: "string" },
          state: { type: "string", enum: ["open", "closed", "all"] },
        },
        ["repo"],
      ),
      annotations: { readOnlyHint: true },
    },
  },
  {
    serverId: "demo-srv-linear",
    tool: {
      id: "demo-tool-linear-list",
      name: "list_issues",
      description: "List issues assigned to the current user.",
      inputSchema: objectSchema({ team: { type: "string" } }),
    },
  },
  {
    serverId: "demo-srv-linear",
    tool: {
      id: "demo-tool-linear-create",
      name: "create_issue",
      description: "Create an issue in a Linear team.",
      inputSchema: objectSchema(
        {
          team: { type: "string" },
          title: { type: "string" },
          description: { type: "string" },
        },
        ["team", "title"],
      ),
    },
  },
  {
    serverId: "demo-srv-linear",
    tool: {
      id: "demo-tool-linear-update",
      name: "update_issue_status",
      description: "Move an issue to a different workflow state.",
      inputSchema: objectSchema(
        {
          issueId: { type: "string" },
          state: { type: "string" },
        },
        ["issueId", "state"],
      ),
      annotations: { destructiveHint: false },
    },
  },
  {
    serverId: "demo-srv-filesystem",
    tool: {
      id: "demo-tool-fs-read",
      name: "read_file",
      description: "Read the contents of a workspace file.",
      inputSchema: objectSchema(
        { path: { type: "string", description: "Relative path" } },
        ["path"],
      ),
      annotations: { readOnlyHint: true },
    },
  },
  {
    serverId: "demo-srv-filesystem",
    tool: {
      id: "demo-tool-fs-write",
      name: "write_file",
      description: "Write a file inside the allowed workspace.",
      inputSchema: objectSchema(
        {
          path: { type: "string" },
          content: { type: "string" },
        },
        ["path", "content"],
      ),
      annotations: { destructiveHint: true },
    },
  },
  {
    serverId: "demo-srv-filesystem",
    tool: {
      id: "demo-tool-fs-list",
      name: "list_directory",
      description: "List files and folders in a directory.",
      inputSchema: objectSchema({ path: { type: "string" } }, ["path"]),
      annotations: { readOnlyHint: true },
    },
  },
  {
    serverId: "demo-srv-filesystem",
    tool: {
      id: "demo-tool-fs-search",
      name: "search_files",
      description: "Search workspace files by name.",
      inputSchema: objectSchema({ pattern: { type: "string" } }, ["pattern"]),
      annotations: { readOnlyHint: true },
    },
  },
  {
    serverId: "demo-srv-postgres",
    tool: {
      id: "demo-tool-pg-query",
      name: "query",
      description: "Run a read-only SQL query.",
      inputSchema: objectSchema({ sql: { type: "string" } }, ["sql"]),
      annotations: { readOnlyHint: true },
    },
  },
  {
    serverId: "demo-srv-postgres",
    tool: {
      id: "demo-tool-pg-tables",
      name: "list_tables",
      description: "List tables in the public schema.",
      inputSchema: objectSchema({}),
      annotations: { readOnlyHint: true },
    },
  },
  {
    serverId: "demo-srv-slack",
    tool: {
      id: "demo-tool-slack-search",
      name: "slack_search",
      description: "Search Slack messages and channels.",
      inputSchema: objectSchema({ query: { type: "string" } }, ["query"]),
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
  },
  {
    serverId: "demo-srv-slack",
    tool: {
      id: "demo-tool-slack-send",
      name: "slack_send_message",
      description: "Send a message to a Slack channel.",
      inputSchema: objectSchema(
        {
          channel: { type: "string" },
          text: { type: "string" },
        },
        ["channel", "text"],
      ),
      annotations: { openWorldHint: true },
    },
  },
  {
    serverId: "demo-srv-staging",
    tool: {
      id: "demo-tool-staging-deploy",
      name: "deploy_preview",
      description: "Deploy the current branch to the staging environment.",
      inputSchema: objectSchema(
        { branch: { type: "string" } },
        ["branch"],
      ),
      annotations: { destructiveHint: true, openWorldHint: true },
    },
    overrides: { enabled: 0 },
  },
  {
    serverId: "demo-srv-playwright",
    tool: {
      id: "demo-tool-pw-navigate",
      name: "browser_navigate",
      description: "Open a URL in a headless browser.",
      inputSchema: objectSchema({ url: { type: "string" } }, ["url"]),
    },
  },
  {
    serverId: "demo-srv-playwright",
    tool: {
      id: "demo-tool-pw-screenshot",
      name: "browser_screenshot",
      description: "Capture a screenshot of the current page.",
      inputSchema: objectSchema({ fullPage: { type: "boolean" } }),
      annotations: { readOnlyHint: true },
    },
  },
  {
    serverId: "demo-srv-sandbox-echo",
    tool: {
      id: "demo-tool-echo-echo",
      name: "echo",
      description: "Return the text that was sent.",
      inputSchema: objectSchema({ text: { type: "string" } }, ["text"]),
    },
  },
  {
    serverId: "demo-srv-sandbox-echo",
    tool: {
      id: "demo-tool-echo-ping",
      name: "ping",
      description: "Health check that returns pong.",
      inputSchema: objectSchema({}),
      annotations: { readOnlyHint: true },
    },
  },
];

const PRIMITIVES: Array<{
  id: string;
  serverId: string;
  kind: "resource" | "resource_template" | "prompt";
  name: string;
  description: string;
  payload: Record<string, unknown>;
  timestamp: number;
}> = [
  {
    id: "demo-prim-github-readme",
    serverId: "demo-srv-github",
    kind: "resource",
    name: "acme-readme",
    description: "Acme engineering handbook",
    payload: {
      uri: "github://org/acme/readme",
      name: "acme-readme",
      description: "Acme engineering handbook",
      mimeType: "text/markdown",
    },
    timestamp: at(1),
  },
  {
    id: "demo-prim-github-issue-template",
    serverId: "demo-srv-github",
    kind: "resource_template",
    name: "issue-template",
    description: "Template for addressing a repository issue",
    payload: {
      uriTemplate: "github://repos/{owner}/{repo}/issues/{number}",
      name: "issue-template",
      description: "Template for addressing a repository issue",
    },
    timestamp: at(1),
  },
  {
    id: "demo-prim-github-triage",
    serverId: "demo-srv-github",
    kind: "prompt",
    name: "issue_triage",
    description: "Draft a triage summary for an issue",
    payload: {
      name: "issue_triage",
      description: "Draft a triage summary for an issue",
      arguments: [{ name: "issue_number", required: true }],
    },
    timestamp: at(1),
  },
  {
    id: "demo-prim-fs-readme",
    serverId: "demo-srv-filesystem",
    kind: "resource",
    name: "workspace-readme",
    description: "Workspace README file",
    payload: {
      uri: "file:///workspace/README.md",
      name: "workspace-readme",
      description: "Workspace README file",
      mimeType: "text/markdown",
    },
    timestamp: at(4),
  },
  {
    id: "demo-prim-fs-file-template",
    serverId: "demo-srv-filesystem",
    kind: "resource_template",
    name: "workspace-file",
    description: "Read any file in the workspace",
    payload: {
      uriTemplate: "file:///workspace/{path}",
      name: "workspace-file",
      description: "Read any file in the workspace",
    },
    timestamp: at(4),
  },
];

type ApiKeySeed = {
  id: string;
  hubId: string;
  label: string;
  createdBy: string;
  createdAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
};

const API_KEYS: ApiKeySeed[] = [
  {
    id: "demo-key-acme-owner",
    hubId: HUB_ACME,
    label: "Production gateway",
    createdBy: "demo-user-owner",
    createdAt: at(27),
    lastUsedAt: at(0, HOUR),
    revokedAt: null,
  },
  {
    id: "demo-key-acme-owner-staging",
    hubId: HUB_ACME,
    label: "Acme staging key",
    createdBy: "demo-user-owner",
    createdAt: at(9),
    lastUsedAt: null,
    revokedAt: null,
  },
  {
    id: "demo-key-acme-member",
    hubId: HUB_ACME,
    label: "Priya laptop",
    createdBy: "demo-user-member",
    createdAt: at(15),
    lastUsedAt: at(1),
    revokedAt: null,
  },
  {
    id: "demo-key-acme-ci-old",
    hubId: HUB_ACME,
    label: "CI runner (rotated)",
    createdBy: "demo-user-admin",
    createdAt: at(21),
    lastUsedAt: at(7),
    revokedAt: at(6),
  },
  {
    id: "demo-key-sandbox-owner",
    hubId: HUB_SANDBOX,
    label: "Sandbox key",
    createdBy: "demo-user-owner",
    createdAt: at(16),
    lastUsedAt: at(2),
    revokedAt: null,
  },
  {
    id: "demo-key-sandbox-revoked",
    hubId: HUB_SANDBOX,
    label: "Expired sandbox key",
    createdBy: "demo-user-owner",
    createdAt: at(16),
    lastUsedAt: at(13),
    revokedAt: at(12),
  },
  {
    id: "demo-key-outsider-owner",
    hubId: HUB_OUTSIDER,
    label: "Sofia's laptop",
    createdBy: "demo-user-outsider",
    createdAt: at(14),
    lastUsedAt: at(5),
    revokedAt: null,
  },
];

const SHARES: Array<{
  id: string;
  hubId: string;
  serverId: string | null;
  label: string;
  token: string;
  createdBy: string;
  createdAt: number;
  revokedAt: number | null;
}> = [
  {
    id: "demo-share-acme-hub",
    hubId: HUB_ACME,
    serverId: null,
    label: "Acme Labs (hub)",
    token: "demoShareAcmeHubReadOnlyToken2026",
    createdBy: "demo-user-owner",
    createdAt: at(11),
    revokedAt: null,
  },
  {
    id: "demo-share-github",
    hubId: HUB_ACME,
    serverId: "demo-srv-github",
    label: "GitHub (server)",
    token: "demoShareGithubReadOnlyToken2026",
    createdBy: "demo-user-owner",
    createdAt: at(8),
    revokedAt: null,
  },
  {
    id: "demo-share-linear-revoked",
    hubId: HUB_ACME,
    serverId: "demo-srv-linear",
    label: "Linear (server)",
    token: "demoShareLinearRevokedToken2026",
    createdBy: "demo-user-admin",
    createdAt: at(13),
    revokedAt: at(10),
  },
  {
    id: "demo-share-sandbox-hub",
    hubId: HUB_SANDBOX,
    serverId: null,
    label: "Sandbox (hub)",
    token: "demoShareSandboxHubReadOnlyToken2026",
    createdBy: "demo-user-owner",
    createdAt: at(17),
    revokedAt: null,
  },
];

const INVITES: Array<{
  id: string;
  hubId: string;
  email: string;
  role: "admin" | "member";
  token: string;
  invitedBy: string;
  expiresAt: number;
  acceptedAt: number | null;
  createdAt: number;
}> = [
  {
    id: "demo-invite-acme-newcomer",
    hubId: HUB_ACME,
    email: "newcomer@demo.mcport.dev",
    role: "member",
    token: "demoInviteAcmeNewcomerToken2026",
    invitedBy: "demo-user-owner",
    expiresAt: daysFromAnchor(7),
    acceptedAt: null,
    createdAt: at(2),
  },
  {
    id: "demo-invite-acme-expired",
    hubId: HUB_ACME,
    email: "expired@demo.mcport.dev",
    role: "member",
    token: "demoInviteAcmeExpiredToken2026",
    invitedBy: "demo-user-admin",
    expiresAt: at(1),
    acceptedAt: null,
    createdAt: at(10),
  },
  {
    id: "demo-invite-acme-accepted",
    hubId: HUB_ACME,
    email: "analyst@demo.mcport.dev",
    role: "member",
    token: "demoInviteAcmeAcceptedToken2026",
    invitedBy: "demo-user-owner",
    expiresAt: daysFromAnchor(3),
    acceptedAt: at(25),
    createdAt: at(26),
  },
  {
    id: "demo-invite-sandbox-qa",
    hubId: HUB_SANDBOX,
    email: "qa@demo.mcport.dev",
    role: "admin",
    token: "demoInviteSandboxQaToken2026",
    invitedBy: "demo-user-owner",
    expiresAt: daysFromAnchor(5),
    acceptedAt: null,
    createdAt: at(1),
  },
];

const PROVIDER_KEYS = [
  {
    id: "demo-pkey-acme-anthropic",
    hubId: HUB_ACME,
    provider: "anthropic",
    key: "sk-ant-demo-seed-0001",
    createdAt: at(23),
    updatedAt: at(4),
  },
];

const FILES: Array<{
  id: string;
  hubId: string;
  name: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}> = [
  {
    id: "demo-file-readme",
    hubId: HUB_ACME,
    name: "README.md",
    content: [
      "# Acme Labs",
      "",
      "Welcome to the Acme Labs MCP workspace.",
      "",
      "- Gateway URL: /api/mcp",
      "- Owners: Maya Chen, Jonas Weber",
      "- Support: platform@acme.example",
      "",
    ].join("\n"),
    createdAt: at(13),
    updatedAt: at(13),
  },
  {
    id: "demo-file-database-env",
    hubId: HUB_ACME,
    name: "database.env",
    content:
      "DATABASE_URL=postgresql://demo:demo@localhost:5432/acme\nREAD_ONLY=true\n",
    createdAt: at(12),
    updatedAt: at(12),
  },
  {
    id: "demo-file-sandbox-config",
    hubId: HUB_SANDBOX,
    name: "sandbox-config.json",
    content: '{"mode":"sandbox","retries":2}\n',
    createdAt: at(9),
    updatedAt: at(9),
  },
];

const MAPPINGS = [
  {
    id: "demo-map-filesystem-readme",
    hubId: HUB_ACME,
    serverId: "demo-srv-filesystem",
    fileId: "demo-file-readme",
    envName: "CONFIG_FILE",
    createdAt: at(13),
  },
  {
    id: "demo-map-postgres-env",
    hubId: HUB_ACME,
    serverId: "demo-srv-postgres",
    fileId: "demo-file-database-env",
    envName: "ENV_FILE",
    createdAt: at(12),
  },
  {
    id: "demo-map-sandbox-config",
    hubId: HUB_SANDBOX,
    serverId: "demo-srv-sandbox-echo",
    fileId: "demo-file-sandbox-config",
    envName: "SANDBOX_CONFIG",
    createdAt: at(9),
  },
];

const ACCESS = [
  {
    id: "demo-access-acme-member-slack",
    hubId: HUB_ACME,
    serverId: "demo-srv-slack",
    userId: "demo-user-member",
    createdAt: at(14),
  },
  {
    id: "demo-access-acme-member-filesystem",
    hubId: HUB_ACME,
    serverId: "demo-srv-filesystem",
    userId: "demo-user-member",
    createdAt: at(14),
  },
  {
    id: "demo-access-acme-analyst-github",
    hubId: HUB_ACME,
    serverId: "demo-srv-github",
    userId: "demo-user-analyst",
    createdAt: at(20),
  },
  {
    id: "demo-access-sandbox-member-playwright",
    hubId: HUB_SANDBOX,
    serverId: "demo-srv-playwright",
    userId: "demo-user-member",
    createdAt: at(15),
  },
];

const RATINGS: Array<{
  id: string;
  catalogId: string;
  userId: string;
  rating: number;
  createdAt: number;
  updatedAt: number;
}> = [
  { id: "demo-rating-github-owner", catalogId: "github", userId: "demo-user-owner", rating: 5, createdAt: at(20), updatedAt: at(20) },
  { id: "demo-rating-github-admin", catalogId: "github", userId: "demo-user-admin", rating: 4, createdAt: at(18), updatedAt: at(18) },
  { id: "demo-rating-github-member", catalogId: "github", userId: "demo-user-member", rating: 4, createdAt: at(16), updatedAt: at(16) },
  { id: "demo-rating-github-outsider", catalogId: "github", userId: "demo-user-outsider", rating: 5, createdAt: at(10), updatedAt: at(10) },
  { id: "demo-rating-slack-owner", catalogId: "slack", userId: "demo-user-owner", rating: 4, createdAt: at(15), updatedAt: at(15) },
  { id: "demo-rating-slack-admin", catalogId: "slack", userId: "demo-user-admin", rating: 5, createdAt: at(14), updatedAt: at(14) },
  { id: "demo-rating-filesystem-member", catalogId: "filesystem", userId: "demo-user-member", rating: 5, createdAt: at(12), updatedAt: at(12) },
  { id: "demo-rating-playwright-admin", catalogId: "playwright", userId: "demo-user-admin", rating: 4, createdAt: at(11), updatedAt: at(11) },
  { id: "demo-rating-playwright-member", catalogId: "playwright", userId: "demo-user-member", rating: 4, createdAt: at(9), updatedAt: at(9) },
  { id: "demo-rating-lazyweb-outsider", catalogId: "lazyweb", userId: "demo-user-outsider", rating: 3, createdAt: at(8), updatedAt: at(8) },
];

const NOTIFICATIONS: Array<{
  id: string;
  userId: string;
  hubId: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: number | null;
  createdAt: number;
}> = [
  {
    id: "demo-notif-01",
    userId: "demo-user-owner",
    hubId: HUB_ACME,
    type: "team",
    title: "New member joined Acme Labs",
    body: "Liam Okafor accepted the invite and joined as member.",
    link: "/teams",
    readAt: at(25),
    createdAt: at(26),
  },
  {
    id: "demo-notif-02",
    userId: "demo-user-owner",
    hubId: HUB_ACME,
    type: "server",
    title: "Server needs attention",
    body: "Broken legacy server failed to start: spawn legacy-server.js ENOENT.",
    link: "/servers/demo-srv-broken",
    readAt: null,
    createdAt: at(6),
  },
  {
    id: "demo-notif-03",
    userId: "demo-user-owner",
    hubId: HUB_ACME,
    type: "share",
    title: "Share link viewed",
    body: "Someone opened the read-only share for GitHub.",
    link: "/sharing",
    readAt: null,
    createdAt: at(3),
  },
  {
    id: "demo-notif-04",
    userId: "demo-user-owner",
    hubId: HUB_ACME,
    type: "system",
    title: "Weekly summary ready",
    body: "Review tool calls, errors, and discovery changes from the last 7 days.",
    link: "/logs",
    readAt: null,
    createdAt: at(1),
  },
  {
    id: "demo-notif-05",
    userId: "demo-user-owner",
    hubId: HUB_ACME,
    type: "key",
    title: "API key revoked",
    body: "CI runner (rotated) was revoked by Jonas Weber.",
    link: "/keys",
    readAt: at(9),
    createdAt: at(10),
  },
  {
    id: "demo-notif-06",
    userId: "demo-user-admin",
    hubId: HUB_ACME,
    type: "team",
    title: "Added as admin to Acme Labs",
    body: "Maya Chen added you as an admin.",
    link: "/teams",
    readAt: at(28),
    createdAt: at(29),
  },
  {
    id: "demo-notif-07",
    userId: "demo-user-admin",
    hubId: HUB_ACME,
    type: "server",
    title: "Tool schema change detected",
    body: "create_issue in GitHub changed since the last discovery.",
    link: "/servers/demo-srv-github",
    readAt: null,
    createdAt: at(5),
  },
  {
    id: "demo-notif-08",
    userId: "demo-user-admin",
    hubId: HUB_ACME,
    type: "team",
    title: "Invite accepted",
    body: "Liam Okafor accepted the invite to Acme Labs.",
    link: "/teams",
    readAt: at(24),
    createdAt: at(25),
  },
  {
    id: "demo-notif-09",
    userId: "demo-user-member",
    hubId: HUB_ACME,
    type: "team",
    title: "Welcome to Acme Labs",
    body: "Maya Chen added you to the workspace as member.",
    link: "/dashboard",
    readAt: at(27),
    createdAt: at(28),
  },
  {
    id: "demo-notif-10",
    userId: "demo-user-member",
    hubId: HUB_ACME,
    type: "access",
    title: "Slack access granted",
    body: "You can now use Slack through the gateway and playground.",
    link: "/servers/demo-srv-slack",
    readAt: null,
    createdAt: at(2),
  },
  {
    id: "demo-notif-11",
    userId: "demo-user-analyst",
    hubId: HUB_ACME,
    type: "access",
    title: "GitHub access granted",
    body: "Maya Chen shared GitHub access with you.",
    link: "/servers/demo-srv-github",
    readAt: null,
    createdAt: at(4),
  },
  {
    id: "demo-notif-12",
    userId: "demo-user-outsider",
    hubId: HUB_OUTSIDER,
    type: "system",
    title: "Welcome to MCPort",
    body: "Your personal workspace is ready. Add a server to get started.",
    link: "/dashboard",
    readAt: null,
    createdAt: at(15),
  },
];

type LogSeed = {
  hubId: string | null;
  level: "info" | "warn" | "error";
  source: "gateway" | "playground" | "server" | "auth";
  serverId: string | null;
  toolName: string | null;
  event: string;
  message: string | null;
  meta: Record<string, unknown> | null;
  durationMs: number | null;
  createdAt: number;
};

function buildLogs(): LogSeed[] {
  const logs: LogSeed[] = [];
  const acmeTools: Array<{ serverId: string; tool: string }> = [
    { serverId: "demo-srv-github", tool: "search_repositories" },
    { serverId: "demo-srv-github", tool: "create_issue" },
    { serverId: "demo-srv-linear", tool: "list_issues" },
    { serverId: "demo-srv-filesystem", tool: "read_file" },
    { serverId: "demo-srv-postgres", tool: "query" },
    { serverId: "demo-srv-slack", tool: "slack_search" },
  ];
  const acmeEvents = [
    "tool_call",
    "tool_call",
    "tool_call",
    "tool_call",
    "playground_chat",
    "server_discovered",
    "api_key_created",
  ];

  for (let index = 0; index < 90; index += 1) {
    const createdAt = at(30) + Math.round(((index + 1) * 30 * DAY) / 91);
    const slot = index % acmeEvents.length;
    const level: LogSeed["level"] =
      index % 17 === 0 ? "error" : index % 11 === 0 ? "warn" : "info";
    const meta: Record<string, unknown> | null =
      index % 13 === 0 ? null : { seed: true, step: index + 1 };
    const prefix = index % 13 === 0 ? "[demo] " : "";
    const toolPick = acmeTools[index % acmeTools.length];

    if (index % 17 === 0) {
      const failed = index % 34 === 0;
      logs.push({
        hubId: HUB_ACME,
        level: "error",
        source: failed ? "server" : "gateway",
        serverId: failed ? "demo-srv-broken" : toolPick.serverId,
        toolName: failed ? null : toolPick.tool,
        event: failed ? "discovery_failed" : "tool_call_failed",
        message: failed
          ? `${prefix}Discovery failed: spawn legacy-server.js ENOENT`
          : `${prefix}Tool call failed: upstream closed the connection`,
        meta,
        durationMs: failed ? null : 250 + index * 3,
        createdAt,
      });
      continue;
    }

    if (slot === 4) {
      logs.push({
        hubId: HUB_ACME,
        level,
        source: "playground",
        serverId: null,
        toolName: null,
        event: "playground_chat",
        message: `${prefix}Playground chat completed with ${1 + (index % 3)} tool calls`,
        meta,
        durationMs: 900 + index * 4,
        createdAt,
      });
      continue;
    }

    if (slot === 5) {
      logs.push({
        hubId: HUB_ACME,
        level,
        source: "server",
        serverId: toolPick.serverId,
        toolName: null,
        event: "server_discovered",
        message: `${prefix}Discovered tools for server (${2 + (index % 4)} tools)`,
        meta,
        durationMs: 120 + index * 2,
        createdAt,
      });
      continue;
    }

    if (slot === 6) {
      logs.push({
        hubId: HUB_ACME,
        level,
        source: "auth",
        serverId: null,
        toolName: null,
        event: "api_key_created",
        message: `${prefix}API key activity recorded`,
        meta,
        durationMs: null,
        createdAt,
      });
      continue;
    }

    logs.push({
      hubId: HUB_ACME,
      level,
      source: "gateway",
      serverId: toolPick.serverId,
      toolName: toolPick.tool,
      event: "tool_call",
      message: `${prefix}Called tool "${toolPick.tool}"`,
      meta,
      durationMs: 60 + index * 7,
      createdAt,
    });
  }

  const sandboxTools = [
    { serverId: "demo-srv-playwright", tool: "browser_navigate" },
    { serverId: "demo-srv-playwright", tool: "browser_screenshot" },
    { serverId: "demo-srv-sandbox-echo", tool: "echo" },
  ];

  for (let index = 0; index < 20; index += 1) {
    const createdAt = at(19) + Math.round(((index + 1) * 19 * DAY) / 21);
    const toolPick = sandboxTools[index % sandboxTools.length];
    const level: LogSeed["level"] =
      index % 9 === 0 ? "warn" : index % 14 === 0 ? "error" : "info";
    const meta: Record<string, unknown> | null =
      index % 7 === 0 ? null : { seed: true, step: 100 + index };
    const prefix = index % 7 === 0 ? "[demo] " : "";
    if (index % 4 === 0) {
      logs.push({
        hubId: HUB_SANDBOX,
        level,
        source: "server",
        serverId: toolPick.serverId,
        toolName: null,
        event: "server_discovered",
        message: `${prefix}Discovered tools for sandbox server`,
        meta,
        durationMs: 140 + index * 3,
        createdAt,
      });
      continue;
    }
    logs.push({
      hubId: HUB_SANDBOX,
      level,
      source: index % 5 === 0 ? "playground" : "gateway",
      serverId: toolPick.serverId,
      toolName: toolPick.tool,
      event: index % 5 === 0 ? "playground_chat" : "tool_call",
      message:
        index % 5 === 0
          ? `${prefix}Playground chat completed with 1 tool call`
          : `${prefix}Called tool "${toolPick.tool}" in Sandbox`,
      meta,
      durationMs: 75 + index * 6,
      createdAt,
    });
  }

  for (let index = 0; index < 10; index += 1) {
    const createdAt = at(14) + Math.round(((index + 1) * 14 * DAY) / 11);
    logs.push({
      hubId: HUB_OUTSIDER,
      level: index % 3 === 0 ? "error" : "info",
      source: index % 3 === 0 ? "server" : "auth",
      serverId: index % 3 === 0 ? "demo-srv-personal-notes" : null,
      toolName: null,
      event: index % 3 === 0 ? "discovery_failed" : "hub_created",
      message:
        index % 3 === 0
          ? "Discovery failed: spawn notes-server.js ENOENT"
          : "Personal workspace activity recorded",
      meta: { seed: true, step: 200 + index },
      durationMs: null,
      createdAt,
    });
  }

  logs.push({
    hubId: null,
    level: "info",
    source: "server",
    serverId: null,
    toolName: null,
    event: "system_started",
    message: "Demo dataset seeded",
    meta: { seed: true, anchor: new Date(args.anchor).toISOString() },
    durationMs: null,
    createdAt: args.anchor,
  });

  return logs;
}

async function main(
  ensureAuthTables: () => Promise<void>,
  getDb: typeof import("../src/lib/db").getDb,
): Promise<void> {
  await ensureAuthTables();
  const db = getDb();
  const passwordHash = await hashPassword(PASSWORD);

  const wipe = db.transaction(() => {
    db.prepare("DELETE FROM logs WHERE metaJson LIKE '%\"seed\":true%' OR message LIKE '[demo]%'").run();
    db.prepare("DELETE FROM notifications WHERE id LIKE 'demo-notif-%'").run();
    db.prepare("DELETE FROM catalog_ratings WHERE id LIKE 'demo-rating-%'").run();
    db.prepare("DELETE FROM server_access WHERE id LIKE 'demo-access-%'").run();
    db.prepare("DELETE FROM server_file_mappings WHERE id LIKE 'demo-map-%'").run();
    db.prepare("DELETE FROM hub_files WHERE id LIKE 'demo-file-%'").run();
    db.prepare("DELETE FROM provider_keys WHERE id LIKE 'demo-pkey-%'").run();
    db.prepare("DELETE FROM hub_shares WHERE id LIKE 'demo-share-%'").run();
    db.prepare("DELETE FROM hub_invites WHERE id LIKE 'demo-invite-%'").run();
    db.prepare("DELETE FROM api_keys WHERE id LIKE 'demo-key-%'").run();
    db.prepare("DELETE FROM server_primitives WHERE id LIKE 'demo-prim-%'").run();
    db.prepare("DELETE FROM server_tools WHERE id LIKE 'demo-tool-%'").run();
    db.prepare("DELETE FROM oauth_flows WHERE serverId LIKE 'demo-srv-%'").run();
    db.prepare("DELETE FROM servers WHERE id LIKE 'demo-srv-%'").run();
    db.prepare("DELETE FROM hub_members WHERE id LIKE 'demo-member-%'").run();
    db.prepare("DELETE FROM hubs WHERE id LIKE 'demo-hub-%'").run();
    const emails = USERS.map((user) => user.email);
    db.prepare(
      `DELETE FROM "user" WHERE id LIKE 'demo-user-%' OR email IN (${emails.map(() => "?").join(", ")})`,
    ).run(...emails);
  });
  wipe();

  const insertAll = db.transaction(() => {
    const insertUser = db.prepare(
      `INSERT INTO "user" (id, name, email, emailVerified, image, createdAt, updatedAt)
       VALUES (?, ?, ?, 1, NULL, ?, ?)`,
    );
    const insertAccount = db.prepare(
      `INSERT INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt)
       VALUES (?, ?, 'credential', ?, ?, ?, ?)`,
    );
    for (const user of USERS) {
      const createdAt = at(30);
      insertUser.run(user.id, user.name, user.email, createdAt, createdAt);
      insertAccount.run(`demo-account-${user.id}`, user.id, user.id, passwordHash, createdAt, createdAt);
    }

    const insertHub = db.prepare(
      "INSERT INTO hubs (id, userId, name, createdAt) VALUES (?, ?, ?, ?)",
    );
    for (const hub of HUBS) {
      insertHub.run(hub.id, hub.userId, hub.name, hub.createdAt);
    }

    const insertMember = db.prepare(
      "INSERT INTO hub_members (id, hubId, userId, role, createdAt) VALUES (?, ?, ?, ?, ?)",
    );
    for (const member of MEMBERS) {
      insertMember.run(member.id, member.hubId, member.userId, member.role, member.createdAt);
    }

    const insertServer = db.prepare(
      `INSERT INTO servers (
        id, hubId, name, slug, description, catalogId, transport, command, argsJson, url,
        envEnc, headersEnc, oauthClientId, oauthClientSecretEnc, oauthScopes,
        oauthClientInfoEnc, oauthTokenEnc, notes, customInstructions, enabled,
        lastError, lastDiscoveredAt, createdAt, updatedAt
      ) VALUES (
        @id, @hubId, @name, @slug, @description, @catalogId, @transport, @command, @argsJson, @url,
        @envEnc, @headersEnc, @oauthClientId, @oauthClientSecretEnc, @oauthScopes,
        @oauthClientInfoEnc, @oauthTokenEnc, @notes, @customInstructions, @enabled,
        @lastError, @lastDiscoveredAt, @createdAt, @updatedAt
      )`,
    );
    for (const server of SERVERS) {
      insertServer.run({
        id: server.id,
        hubId: server.hubId,
        name: server.name,
        slug: slugify(server.name),
        description: server.description,
        catalogId: server.catalogId,
        transport: server.transport,
        command: server.command ?? null,
        argsJson: JSON.stringify(server.args ?? []),
        url: server.url ?? null,
        envEnc: encryptJson(server.env ?? null),
        headersEnc: encryptJson(server.headers ?? null),
        oauthClientId: server.oauthClientId ?? null,
        oauthClientSecretEnc: encryptJson(server.oauthClientSecret ?? null),
        oauthScopes: server.oauthScopes ?? null,
        oauthClientInfoEnc: encryptJson(server.oauthClientInfo ?? null),
        oauthTokenEnc: encryptJson(server.oauthToken ?? null),
        notes: server.notes ?? null,
        customInstructions: server.customInstructions ?? null,
        enabled: server.enabled ?? 1,
        lastError: server.lastError ?? null,
        lastDiscoveredAt: server.lastDiscoveredAt ?? null,
        createdAt: server.createdAt,
        updatedAt: server.updatedAt,
      });
    }

    const insertTool = db.prepare(
      `INSERT INTO server_tools (
        id, serverId, name, description, inputSchemaJson, annotationsJson, hash,
        enabled, changed, createdAt, updatedAt
      ) VALUES (
        @id, @serverId, @name, @description, @inputSchemaJson, @annotationsJson, @hash,
        @enabled, @changed, @createdAt, @updatedAt
      )`,
    );
    const serverById = new Map(SERVERS.map((server) => [server.id, server]));
    for (const item of TOOLS) {
      const server = serverById.get(item.serverId);
      if (!server) throw new Error(`Unknown tool server: ${item.serverId}`);
      const timestamp = server.lastDiscoveredAt ?? server.updatedAt;
      insertTool.run(toolRow(item.serverId, item.tool, timestamp, item.overrides));
    }

    const insertPrimitive = db.prepare(
      `INSERT INTO server_primitives (
        id, serverId, kind, name, description, payloadJson, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const primitive of PRIMITIVES) {
      insertPrimitive.run(
        primitive.id,
        primitive.serverId,
        primitive.kind,
        primitive.name,
        primitive.description,
        JSON.stringify(primitive.payload),
        primitive.timestamp,
        primitive.timestamp,
      );
    }

    const insertFile = db.prepare(
      `INSERT INTO hub_files (id, hubId, name, contentEnc, size, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const file of FILES) {
      insertFile.run(
        file.id,
        file.hubId,
        file.name,
        encryptJson({ contentBase64: base64(file.content) }),
        Buffer.byteLength(file.content, "utf8"),
        file.createdAt,
        file.updatedAt,
      );
    }

    const insertMapping = db.prepare(
      `INSERT INTO server_file_mappings (id, hubId, serverId, fileId, envName, createdAt)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    for (const mapping of MAPPINGS) {
      insertMapping.run(
        mapping.id,
        mapping.hubId,
        mapping.serverId,
        mapping.fileId,
        mapping.envName,
        mapping.createdAt,
      );
    }

    const insertProviderKey = db.prepare(
      `INSERT INTO provider_keys (id, hubId, provider, keyEnc, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    for (const providerKey of PROVIDER_KEYS) {
      insertProviderKey.run(
        providerKey.id,
        providerKey.hubId,
        providerKey.provider,
        encryptJson({ key: providerKey.key }),
        providerKey.createdAt,
        providerKey.updatedAt,
      );
    }

    const insertApiKey = db.prepare(
      `INSERT INTO api_keys (id, hubId, label, keyHash, prefix, last4, createdBy, createdAt, lastUsedAt, revokedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const key of API_KEYS) {
      const raw = apiKeyRaw(key.id);
      insertApiKey.run(
        key.id,
        key.hubId,
        key.label,
        sha256Hex(raw),
        raw.slice(0, 10),
        raw.slice(-4),
        key.createdBy,
        key.createdAt,
        key.lastUsedAt,
        key.revokedAt,
      );
    }

    const insertShare = db.prepare(
      `INSERT INTO hub_shares (id, hubId, serverId, label, tokenHash, createdBy, createdAt, revokedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const share of SHARES) {
      insertShare.run(
        share.id,
        share.hubId,
        share.serverId,
        share.label,
        sha256Hex(share.token),
        share.createdBy,
        share.createdAt,
        share.revokedAt,
      );
    }

    const insertInvite = db.prepare(
      `INSERT INTO hub_invites (id, hubId, email, role, tokenHash, invitedBy, expiresAt, acceptedAt, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const invite of INVITES) {
      insertInvite.run(
        invite.id,
        invite.hubId,
        invite.email,
        invite.role,
        sha256Hex(invite.token),
        invite.invitedBy,
        invite.expiresAt,
        invite.acceptedAt,
        invite.createdAt,
      );
    }

    const insertAccess = db.prepare(
      "INSERT INTO server_access (id, hubId, serverId, userId, createdAt) VALUES (?, ?, ?, ?, ?)",
    );
    for (const access of ACCESS) {
      insertAccess.run(
        access.id,
        access.hubId,
        access.serverId,
        access.userId,
        access.createdAt,
      );
    }

    const insertRating = db.prepare(
      `INSERT INTO catalog_ratings (id, catalogId, userId, rating, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    for (const rating of RATINGS) {
      insertRating.run(
        rating.id,
        rating.catalogId,
        rating.userId,
        rating.rating,
        rating.createdAt,
        rating.updatedAt,
      );
    }

    const insertNotification = db.prepare(
      `INSERT INTO notifications (id, userId, hubId, type, title, body, link, readAt, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const notification of NOTIFICATIONS) {
      insertNotification.run(
        notification.id,
        notification.userId,
        notification.hubId,
        notification.type,
        notification.title,
        notification.body,
        notification.link,
        notification.readAt,
        notification.createdAt,
      );
    }

    const insertLog = db.prepare(
      `INSERT INTO logs (hubId, level, source, serverId, toolName, event, message, metaJson, durationMs, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const log of buildLogs()) {
      insertLog.run(
        log.hubId,
        log.level,
        log.source,
        log.serverId,
        log.toolName,
        log.event,
        log.message ? log.message.slice(0, 1000) : null,
        log.meta === null ? null : JSON.stringify(log.meta),
        log.durationMs,
        log.createdAt,
      );
    }
  });
  insertAll();

  checkIntegrity(db);

  const countRows = (sql: string): number => {
    const row = db.prepare(sql).get() as { count: number };
    return Number(row.count);
  };
  const counts: Record<string, number> = {
    users: countRows(`SELECT COUNT(*) AS count FROM "user" WHERE id LIKE 'demo-user-%'`),
    hubs: countRows("SELECT COUNT(*) AS count FROM hubs WHERE id LIKE 'demo-hub-%'"),
    members: countRows("SELECT COUNT(*) AS count FROM hub_members WHERE id LIKE 'demo-member-%'"),
    servers: countRows("SELECT COUNT(*) AS count FROM servers WHERE id LIKE 'demo-srv-%'"),
    tools: countRows("SELECT COUNT(*) AS count FROM server_tools WHERE id LIKE 'demo-tool-%'"),
    primitives: countRows(
      "SELECT COUNT(*) AS count FROM server_primitives WHERE id LIKE 'demo-prim-%'",
    ),
    files: countRows("SELECT COUNT(*) AS count FROM hub_files WHERE id LIKE 'demo-file-%'"),
    mappings: countRows(
      "SELECT COUNT(*) AS count FROM server_file_mappings WHERE id LIKE 'demo-map-%'",
    ),
    providerKeys: countRows(
      "SELECT COUNT(*) AS count FROM provider_keys WHERE id LIKE 'demo-pkey-%'",
    ),
    access: countRows("SELECT COUNT(*) AS count FROM server_access WHERE id LIKE 'demo-access-%'"),
    apiKeys: countRows("SELECT COUNT(*) AS count FROM api_keys WHERE id LIKE 'demo-key-%'"),
    shares: countRows("SELECT COUNT(*) AS count FROM hub_shares WHERE id LIKE 'demo-share-%'"),
    invites: countRows("SELECT COUNT(*) AS count FROM hub_invites WHERE id LIKE 'demo-invite-%'"),
    ratings: countRows(
      "SELECT COUNT(*) AS count FROM catalog_ratings WHERE id LIKE 'demo-rating-%'",
    ),
    notifications: countRows(
      "SELECT COUNT(*) AS count FROM notifications WHERE id LIKE 'demo-notif-%'",
    ),
    logs: countRows(
      "SELECT COUNT(*) AS count FROM logs WHERE metaJson LIKE '%\"seed\":true%' OR message LIKE '[demo]%'",
    ),
  };

  const appUrl = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
  const summary = {
    anchor: new Date(args.anchor).toISOString(),
    dataDir: args.dataDir,
    password: PASSWORD,
    users: USERS.map((user) => ({ ...user, password: PASSWORD })),
    hubs: HUBS,
    members: MEMBERS.map((member) => ({
      hubId: member.hubId,
      userId: member.userId,
      role: member.role,
    })),
    apiKeys: API_KEYS.map((key) => ({
      id: key.id,
      hubId: key.hubId,
      label: key.label,
      key: apiKeyRaw(key.id),
      revoked: key.revokedAt !== null,
    })),
    shares: SHARES.map((share) => ({
      id: share.id,
      hubId: share.hubId,
      serverId: share.serverId,
      token: share.token,
      url: `${appUrl}/s/${share.token}`,
      revoked: share.revokedAt !== null,
    })),
    invites: INVITES.map((invite) => ({
      id: invite.id,
      hubId: invite.hubId,
      email: invite.email,
      role: invite.role,
      token: invite.token,
      url: `${appUrl}/invite/${invite.token}`,
      expiresAt: new Date(invite.expiresAt).toISOString(),
      accepted: invite.acceptedAt !== null,
    })),
    counts,
  };

  if (args.summary === "json") {
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  } else {
    const lines: string[] = [];
    lines.push(`Seeded demo data into ${args.dataDir}`);
    lines.push(`Anchor: ${summary.anchor}`);
    lines.push("");
    lines.push(`Accounts (password: ${PASSWORD})`);
    for (const user of USERS) lines.push(`  ${user.email}  ${user.name}  (${user.id})`);
    lines.push("");
    lines.push("Hubs");
    for (const hub of HUBS) lines.push(`  ${hub.name}  (${hub.id})`);
    lines.push("");
    lines.push("Active API keys");
    for (const key of summary.apiKeys.filter((item) => !item.revoked)) {
      lines.push(`  ${key.label}  [${key.hubId}]  ${key.key}`);
    }
    lines.push("");
    lines.push("Public share links");
    for (const share of summary.shares.filter((item) => !item.revoked)) {
      lines.push(`  ${share.id}  ${share.url}`);
    }
    lines.push("");
    lines.push("Pending invites");
    for (const invite of summary.invites.filter((item) => !item.accepted && item.email !== "expired@demo.mcport.dev")) {
      lines.push(`  ${invite.email}  ${invite.url}`);
    }
    lines.push("");
    lines.push(
      `Counts: ${Object.entries(counts)
        .map(([key, value]) => `${key}=${value}`)
        .join(", ")}`,
    );
    process.stdout.write(`${lines.join("\n")}\n`);
  }

  db.close();
}

function checkIntegrity(
  db: ReturnType<typeof import("../src/lib/db").getDb>,
): void {
  const pairs: Array<[string, string, string, string]> = [
    ["hubs", "userId", "user", "id"],
    ["hub_members", "hubId", "hubs", "id"],
    ["hub_members", "userId", "user", "id"],
    ["hub_invites", "hubId", "hubs", "id"],
    ["hub_invites", "invitedBy", "user", "id"],
    ["hub_shares", "hubId", "hubs", "id"],
    ["hub_shares", "serverId", "servers", "id"],
    ["hub_shares", "createdBy", "user", "id"],
    ["servers", "hubId", "hubs", "id"],
    ["server_tools", "serverId", "servers", "id"],
    ["server_primitives", "serverId", "servers", "id"],
    ["hub_files", "hubId", "hubs", "id"],
    ["server_file_mappings", "hubId", "hubs", "id"],
    ["server_file_mappings", "serverId", "servers", "id"],
    ["server_file_mappings", "fileId", "hub_files", "id"],
    ["api_keys", "hubId", "hubs", "id"],
    ["api_keys", "createdBy", "user", "id"],
    ["provider_keys", "hubId", "hubs", "id"],
    ["server_access", "hubId", "hubs", "id"],
    ["server_access", "serverId", "servers", "id"],
    ["server_access", "userId", "user", "id"],
    ["notifications", "userId", "user", "id"],
    ["notifications", "hubId", "hubs", "id"],
    ["catalog_ratings", "userId", "user", "id"],
    ["logs", "hubId", "hubs", "id"],
    ["logs", "serverId", "servers", "id"],
    ["oauth_flows", "hubId", "hubs", "id"],
    ["oauth_flows", "serverId", "servers", "id"],
  ];
  const problems: string[] = [];
  for (const [table, column, refTable, refColumn] of pairs) {
    const row = db
      .prepare(
        `SELECT COUNT(*) AS count FROM "${table}" a
         LEFT JOIN "${refTable}" b ON b."${refColumn}" = a."${column}"
         WHERE a."${column}" IS NOT NULL AND b."${refColumn}" IS NULL`,
      )
      .get() as { count: number };
    if (row.count > 0) {
      problems.push(`${table}.${column} has ${row.count} orphaned row(s)`);
    }
  }
  const foreignKeyViolations = db.pragma("foreign_key_check") as unknown[];
  if (foreignKeyViolations.length > 0) {
    problems.push(`PRAGMA foreign_key_check reported ${foreignKeyViolations.length} violation(s)`);
  }
  if (problems.length > 0) {
    throw new Error(`Seed integrity check failed:\n- ${problems.join("\n- ")}`);
  }
}

async function run(): Promise<void> {
  process.env.MCPORT_DATA_DIR = args.dataDir;
  const { ensureAuthTables } = await import("../src/lib/auth");
  const { getDb } = await import("../src/lib/db");
  await main(ensureAuthTables, getDb);
}

run().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
