import http from "node:http";

const PORT = Number(process.env.MOCK_ANTHROPIC_PORT || 3521);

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

function textOf(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("\n");
  }
  return "";
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);

  if (req.method === "GET" && url.pathname === "/health") {
    return json(res, 200, { ok: true });
  }
  if (req.method === "GET" && url.pathname === "/v1/models") {
    if (!req.headers["x-api-key"]) {
      return json(res, 401, {
        type: "error",
        error: { type: "authentication_error", message: "x-api-key header is required" },
      });
    }
    return json(res, 200, {
      data: [
        { id: "claude-mock-sonnet", display_name: "Claude Mock Sonnet", type: "model" },
        { id: "claude-mock-haiku", display_name: "Claude Mock Haiku", type: "model" },
      ],
      has_more: false,
    });
  }
  if (req.method === "POST" && url.pathname === "/v1/messages") {
    if (!req.headers["x-api-key"]) {
      return json(res, 401, {
        type: "error",
        error: { type: "authentication_error", message: "x-api-key header is required" },
      });
    }
    if (req.headers["anthropic-version"] !== "2023-06-01") {
      return json(res, 400, {
        type: "error",
        error: { type: "invalid_request_error", message: "anthropic-version header required" },
      });
    }
    const raw = await readBody(req);
    let body = {};
    try {
      body = JSON.parse(raw);
    } catch {
      return json(res, 400, {
        type: "error",
        error: { type: "invalid_request_error", message: "Invalid JSON body" },
      });
    }
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const tools = Array.isArray(body.tools) ? body.tools : [];
    const last = messages[messages.length - 1] ?? {};
    const blocks = Array.isArray(last.content) ? last.content : [];
    const toolResults = blocks.filter((block) => block.type === "tool_result");
    if (tools.length > 0 && toolResults.length === 0) {
      const tool = tools[0];
      const input = tool.name.endsWith("__echo") ? { text: "hello from mock" } : {};
      return json(res, 200, {
        id: `msg_mock_${Date.now()}`,
        type: "message",
        role: "assistant",
        model: body.model,
        content: [{ type: "tool_use", id: "toolu_mock_001", name: tool.name, input }],
        stop_reason: "tool_use",
        stop_sequence: null,
        usage: { input_tokens: 12, output_tokens: 8 },
      });
    }
    const summary = toolResults.map((block) => textOf(block.content)).join(" | ");
    const text =
      toolResults.length > 0
        ? `Mock reply: tool returned ${summary}`
        : `Mock reply: ${textOf(last.content)}`;
    return json(res, 200, {
      id: `msg_mock_${Date.now()}`,
      type: "message",
      role: "assistant",
      model: body.model,
      content: [{ type: "text", text }],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 20, output_tokens: 10 },
    });
  }
  json(res, 404, { error: "not_found" });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`mock anthropic listening on http://127.0.0.1:${PORT}`);
});
