export function normalizeBaseUrl(appUrl: string): string {
  return appUrl.replace(/\/+$/, "");
}

export function gatewayUrl(appUrl: string): string {
  return `${normalizeBaseUrl(appUrl)}/api/mcp`;
}

export type Snippet = {
  id: string;
  title: string;
  description: string;
  language: string;
  code: string;
};

export function buildSnippets(appUrl: string, apiKey: string): Snippet[] {
  const url = gatewayUrl(appUrl);
  const bearer = `Bearer ${apiKey}`;

  const claudeCode = `claude mcp add --transport http mcport ${url} \\\n  --header "Authorization: ${bearer}"`;

  const claudeCodeJson = JSON.stringify(
    {
      mcpServers: {
        mcport: {
          type: "http",
          url,
          headers: { Authorization: bearer },
        },
      },
    },
    null,
    2,
  );

  const cursorJson = JSON.stringify(
    {
      mcpServers: {
        mcport: {
          url,
          headers: { Authorization: bearer },
        },
      },
    },
    null,
    2,
  );

  const sdk = `import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";

const client = new Client({ name: "my-client", version: "1.0.0" });
const transport = new StreamableHTTPClientTransport(new URL("${url}"), {
  requestInit: {
    headers: { Authorization: "${bearer}" },
  },
});

await client.connect(transport);
const { tools } = await client.listTools();
console.log(tools.map((tool) => tool.name));

const result = await client.callTool({
  name: tools[0].name,
  arguments: {},
});
console.log(result);
await client.close();`;

  return [
    {
      id: "claude-code",
      title: "Claude Code (CLI)",
      description:
        "Run this once in your terminal to register MCPort in your local Claude Code configuration.",
      language: "bash",
      code: claudeCode,
    },
    {
      id: "claude-code-json",
      title: "Claude Code project config (.mcp.json)",
      description:
        "Add this to a project's .mcp.json (or your user config) if you prefer a file. Claude Code requires the type field for HTTP servers.",
      language: "json",
      code: claudeCodeJson,
    },
    {
      id: "cursor",
      title: "Cursor (.cursor/mcp.json)",
      description:
        "Create .cursor/mcp.json in a project, or ~/.cursor/mcp.json for all projects, then restart Cursor.",
      language: "json",
      code: cursorJson,
    },
    {
      id: "sdk",
      title: "JavaScript / TypeScript SDK",
      description:
        "Use @modelcontextprotocol/client to connect, list tools, and call one from your own script.",
      language: "typescript",
      code: sdk,
    },
  ];
}
