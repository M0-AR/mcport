import http from "node:http";

const PORT = Number(process.env.MOCK_HTTP_MCP_PORT || 3523);
const BASE = `http://127.0.0.1:${PORT}`;

function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json",
    "content-length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
    });
    req.on("end", () => resolve(data));
  });
}

const toolsV1 = [
  {
    name: "search_docs",
    description: "Search the documentation index.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        limit: { type: "integer", default: 5 },
      },
      required: ["query"],
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "get_page",
    description: "Fetch a documentation page by slug.",
    inputSchema: {
      type: "object",
      properties: { slug: { type: "string" } },
      required: ["slug"],
    },
  },
  {
    name: "create_ticket",
    description: "Create a support ticket.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        body: { type: "string" },
        priority: { type: "string", enum: ["low", "normal", "high"] },
      },
      required: ["title"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
  },
];

const toolsV2 = [
  {
    name: "search_docs",
    description: "Search the documentation index (v2 ranking).",
    inputSchema: toolsV1[0].inputSchema,
    annotations: { readOnlyHint: true },
  },
  toolsV1[2],
  {
    name: "list_tags",
    description: "List all documentation tags.",
    inputSchema: { type: "object", properties: {} },
  },
];

const resources = [
  {
    uri: "docs://handbook/welcome",
    name: "welcome",
    description: "Welcome handbook page.",
    mimeType: "text/markdown",
  },
];

const resourceTemplates = [
  {
    uriTemplate: "docs://page/{slug}",
    name: "page",
    description: "Documentation page template.",
    mimeType: "text/markdown",
  },
];

const prompts = [
  {
    name: "summarize_docs",
    description: "Summarize search results for a query.",
    arguments: [{ name: "query", required: true }],
  },
];

function catalogFor(variant) {
  return variant === "2" ? toolsV2 : toolsV1;
}

function handleRpc(message, variant) {
  const { method, params } = message;
  if (method === "initialize") {
    return {
      protocolVersion: params?.protocolVersion ?? "2025-06-18",
      capabilities: { tools: {}, resources: {}, prompts: {} },
      serverInfo: { name: "mcport-test-http", version: variant },
    };
  }
  if (method === "ping") return {};
  if (method === "tools/list") return { tools: catalogFor(variant) };
  if (method === "resources/list") return { resources };
  if (method === "resources/templates/list") return { resourceTemplates };
  if (method === "prompts/list") return { prompts };
  if (method === "tools/call") {
    const name = params?.name;
    const args = params?.arguments ?? {};
    if (name === "search_docs") {
      return {
        content: [{ type: "text", text: `Results for "${String(args.query ?? "")}"` }],
      };
    }
    if (name === "get_page") {
      return {
        content: [{ type: "text", text: `# Page ${String(args.slug ?? "")}` }],
      };
    }
    if (name === "create_ticket") {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ id: "TCK-1001", title: String(args.title ?? "") }),
          },
        ],
      };
    }
    if (name === "list_tags") {
      return { content: [{ type: "text", text: "alpha,beta,gamma" }] };
    }
    return {
      content: [{ type: "text", text: `Unknown tool: ${name}` }],
      isError: true,
    };
  }
  throw Object.assign(new Error(`Method not found: ${method}`), { code: -32601 });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, BASE);

  if (req.method === "GET" && url.pathname === "/health") {
    return json(res, 200, { ok: true });
  }
  if (url.pathname !== "/mcp") {
    return json(res, 404, { error: "not_found" });
  }
  if (req.method === "GET") {
    res.writeHead(405, { allow: "POST" });
    return res.end();
  }
  if (req.method !== "POST") {
    res.writeHead(405, { allow: "POST" });
    return res.end();
  }
  const raw = await readBody(req);
  let message;
  try {
    message = JSON.parse(raw || "{}");
  } catch {
    return json(res, 400, { error: "invalid_request" });
  }
  if (message.id === undefined || message.id === null) {
    res.writeHead(202);
    return res.end();
  }
  const variant = url.searchParams.get("variant") === "2" ? "2" : "1";
  try {
    const result = handleRpc(message, variant);
    return json(res, 200, { jsonrpc: "2.0", id: message.id, result });
  } catch (error) {
    return json(res, 200, {
      jsonrpc: "2.0",
      id: message.id,
      error: { code: error.code ?? -32603, message: error.message },
    });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`mock http mcp listening on ${BASE}`);
});
