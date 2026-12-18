import fs from "node:fs";
import process from "node:process";

const variant = (process.env.MCP_FIXTURE_VARIANT || "1").trim();

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

const toolsV1 = [
  {
    name: "echo",
    description: "Echo back the provided text.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "Text to echo back" },
      },
      required: ["text"],
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "add",
    description: "Add two numbers together.",
    inputSchema: {
      type: "object",
      properties: {
        a: { type: "number" },
        b: { type: "number" },
      },
      required: ["a", "b"],
    },
  },
  {
    name: "sandbox_probe",
    description: "Report the runtime environment seen by the server.",
    inputSchema: {
      type: "object",
      properties: {
        label: { type: "string" },
        count: { type: "integer" },
        verbose: { type: "boolean" },
        mode: { type: "string", enum: ["fast", "slow"], default: "fast" },
      },
    },
  },
  {
    name: "fail_tool",
    description: "Always returns an error result.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "delete_everything",
    description: "Dangerous tool used to test annotations.",
    inputSchema: { type: "object", properties: {} },
    annotations: { destructiveHint: true, readOnlyHint: false },
  },
];

const toolsV2 = [
  {
    name: "echo",
    description: "Echo back the provided text (v2 description).",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "Text to echo back" },
      },
      required: ["text"],
    },
    annotations: { readOnlyHint: true },
  },
  toolsV1[1],
  toolsV1[2],
  toolsV1[3],
  {
    name: "summarize",
    description: "Summarize a block of text.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string" },
        bullets: { type: "integer", default: 3 },
      },
      required: ["text"],
    },
  },
];

const tools = variant === "2" ? toolsV2 : toolsV1;

const resources = [
  {
    uri: "file:///workspace/README.md",
    name: "README",
    description: "Fixture workspace readme.",
    mimeType: "text/markdown",
  },
];

const resourceTemplates = [
  {
    uriTemplate: "file:///workspace/{path}",
    name: "workspace-file",
    description: "Read any file from the fixture workspace.",
    mimeType: "text/plain",
  },
];

const prompts = [
  {
    name: "triage_issue",
    description: "Draft a triage plan for an issue.",
    arguments: [{ name: "title", description: "Issue title", required: true }],
  },
];

function readMappedFile() {
  const file = process.env.CONFIG_FILE;
  if (!file) return null;
  try {
    return fs.readFileSync(file, "utf8");
  } catch (error) {
    return `error: ${error instanceof Error ? error.message : String(error)}`;
  }
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let index = buffer.indexOf("\n");
  while (index >= 0) {
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (line) handle(line);
    index = buffer.indexOf("\n");
  }
});

function reply(id, result) {
  send({ jsonrpc: "2.0", id, result });
}

function handle(line) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return;
  }
  if (message.id === undefined || message.id === null) return;
  const { id, method, params } = message;
  if (method === "initialize") {
    reply(id, {
      protocolVersion: params?.protocolVersion ?? "2025-06-18",
      capabilities: { tools: {}, resources: {}, prompts: {} },
      serverInfo: { name: "mcport-test-stdio", version: "1.0.0" },
    });
    return;
  }
  if (method === "ping") {
    reply(id, {});
    return;
  }
  if (method === "tools/list") {
    reply(id, { tools });
    return;
  }
  if (method === "resources/list") {
    reply(id, { resources });
    return;
  }
  if (method === "resources/templates/list") {
    reply(id, { resourceTemplates });
    return;
  }
  if (method === "prompts/list") {
    reply(id, { prompts });
    return;
  }
  if (method === "tools/call") {
    const name = params?.name;
    const args = params?.arguments ?? {};
    if (name === "echo") {
      reply(id, { content: [{ type: "text", text: String(args.text ?? "") }] });
      return;
    }
    if (name === "add") {
      const sum = Number(args.a) + Number(args.b);
      reply(id, {
        content: [{ type: "text", text: Number.isFinite(sum) ? String(sum) : "NaN" }],
        isError: !Number.isFinite(sum),
      });
      return;
    }
    if (name === "sandbox_probe") {
      reply(id, {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              variant,
              cwd: process.cwd(),
              marker: process.env.MCPORT_FIXTURE_MODE ?? null,
              configFile: readMappedFile(),
              user: typeof process.getuid === "function" ? process.getuid() : null,
            }),
          },
        ],
      });
      return;
    }
    if (name === "fail_tool") {
      reply(id, {
        content: [{ type: "text", text: "simulated tool failure" }],
        isError: true,
      });
      return;
    }
    reply(id, {
      content: [{ type: "text", text: `Unknown tool: ${name}` }],
      isError: true,
    });
    return;
  }
  send({
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  });
}
