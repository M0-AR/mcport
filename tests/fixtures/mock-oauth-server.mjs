import crypto from "node:crypto";
import http from "node:http";

const PORT = Number(process.env.MOCK_OAUTH_PORT || 3522);
const BASE = `http://localhost:${PORT}`;
const RESOURCE = `${BASE}/mcp`;

const clients = new Map();
const codes = new Map();
const accessTokens = new Map();
const refreshTokens = new Map();

function json(res, status, body, headers = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json",
    "content-length": Buffer.byteLength(payload),
    ...headers,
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

function unauthorized(res) {
  json(
    res,
    401,
    { error: "invalid_token", error_description: "Bearer token required" },
    {
      "www-authenticate": `Bearer error="invalid_token", resource_metadata="${BASE}/.well-known/oauth-protected-resource"`,
    },
  );
}

function validAccess(req) {
  const header = req.headers.authorization || "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) return null;
  const entry = accessTokens.get(match[1]);
  if (!entry || entry.expiresAt < Date.now()) return null;
  return entry;
}

const tools = [
  {
    name: "whoami",
    description: "Report the OAuth-authenticated identity.",
    inputSchema: { type: "object", properties: {} },
  },
];

function handleRpc(message, token) {
  const { method, params } = message;
  if (method === "initialize") {
    return {
      protocolVersion: params?.protocolVersion ?? "2025-06-18",
      capabilities: { tools: {} },
      serverInfo: { name: "mock-oauth-mcp", version: "1.0.0" },
    };
  }
  if (method === "ping") return {};
  if (method === "tools/list") return { tools };
  if (method === "tools/call") {
    const name = params?.name;
    if (name === "whoami") {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              authenticated: true,
              clientId: token?.clientId ?? null,
              subject: token?.subject ?? null,
            }),
          },
        ],
      };
    }
    return {
      content: [{ type: "text", text: `Unknown tool: ${name}` }],
      isError: true,
    };
  }
  throw Object.assign(new Error("Method not found"), { code: -32601 });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, BASE);

  if (req.method === "GET" && url.pathname === "/health") {
    return json(res, 200, { ok: true });
  }
  if (req.method === "GET" && url.pathname === "/.well-known/oauth-protected-resource") {
    return json(res, 200, {
      resource: RESOURCE,
      authorization_servers: [BASE],
      scopes_supported: ["mcp:tools"],
      bearer_methods_supported: ["header"],
    });
  }
  if (
    req.method === "GET" &&
    url.pathname.endsWith("/.well-known/oauth-protected-resource/mcp")
  ) {
    return json(res, 200, {
      resource: RESOURCE,
      authorization_servers: [BASE],
      scopes_supported: ["mcp:tools"],
      bearer_methods_supported: ["header"],
    });
  }
  if (
    req.method === "GET" &&
    (url.pathname === "/.well-known/oauth-authorization-server" ||
      url.pathname === "/.well-known/oauth-authorization-server/mcp")
  ) {
    return json(res, 200, {
      issuer: BASE,
      authorization_endpoint: `${BASE}/authorize`,
      token_endpoint: `${BASE}/token`,
      registration_endpoint: `${BASE}/register`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      scopes_supported: ["mcp:tools"],
    });
  }
  if (req.method === "POST" && url.pathname === "/register") {
    const raw = await readBody(req);
    let body = {};
    try {
      body = JSON.parse(raw || "{}");
    } catch {
      return json(res, 400, { error: "invalid_client_metadata" });
    }
    const redirects = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];
    if (redirects.length === 0) {
      return json(res, 400, {
        error: "invalid_redirect_uri",
        error_description: "redirect_uris is required",
      });
    }
    const clientId = `mock-client-${crypto.randomBytes(8).toString("hex")}`;
    clients.set(clientId, { clientId, redirectUris: redirects });
    return json(res, 201, {
      client_id: clientId,
      client_name: body.client_name ?? "mock",
      redirect_uris: redirects,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    });
  }
  if (req.method === "GET" && url.pathname === "/authorize") {
    const q = url.searchParams;
    const client = clients.get(q.get("client_id") ?? "");
    const redirectUri = q.get("redirect_uri") ?? "";
    const challenge = q.get("code_challenge") ?? "";
    const method = q.get("code_challenge_method") ?? "";
    if (!client) return json(res, 400, { error: "invalid_client" });
    if (!client.redirectUris.includes(redirectUri)) {
      return json(res, 400, { error: "invalid_redirect_uri" });
    }
    if (q.get("response_type") !== "code") {
      return json(res, 400, { error: "unsupported_response_type" });
    }
    if (!challenge || method !== "S256") {
      return json(res, 400, { error: "invalid_request", error_description: "PKCE S256 required" });
    }
    const code = crypto.randomBytes(24).toString("hex");
    codes.set(code, {
      clientId: client.clientId,
      redirectUri,
      challenge,
      resource: q.get("resource") ?? RESOURCE,
      scope: q.get("scope") ?? "mcp:tools",
      expiresAt: Date.now() + 5 * 60_000,
    });
    const target = new URL(redirectUri);
    target.searchParams.set("code", code);
    if (q.get("state")) target.searchParams.set("state", q.get("state"));
    target.searchParams.set("iss", BASE);
    res.writeHead(302, { location: target.toString() });
    return res.end();
  }
  if (req.method === "POST" && url.pathname === "/token") {
    const raw = await readBody(req);
    const params = new URLSearchParams(raw);
    if ((req.headers["content-type"] ?? "").includes("application/json")) {
      const parsed = JSON.parse(raw || "{}");
      for (const [key, value] of Object.entries(parsed)) {
        params.set(key, String(value));
      }
    }
    const grantType = params.get("grant_type");
    if (grantType === "authorization_code") {
      const entry = codes.get(params.get("code") ?? "");
      if (!entry) return json(res, 400, { error: "invalid_grant" });
      codes.delete(params.get("code") ?? "");
      if (entry.expiresAt < Date.now()) {
        return json(res, 400, { error: "invalid_grant", error_description: "code expired" });
      }
      if ((params.get("client_id") ?? "") !== entry.clientId) {
        return json(res, 400, { error: "invalid_grant", error_description: "client mismatch" });
      }
      if ((params.get("redirect_uri") ?? "") !== entry.redirectUri) {
        return json(res, 400, { error: "invalid_grant", error_description: "redirect mismatch" });
      }
      const computed = crypto
        .createHash("sha256")
        .update(params.get("code_verifier") ?? "")
        .digest("base64url");
      if (computed !== entry.challenge) {
        return json(res, 400, { error: "invalid_grant", error_description: "PKCE failed" });
      }
      if ((params.get("resource") ?? RESOURCE) !== RESOURCE) {
        return json(res, 400, { error: "invalid_target" });
      }
      const accessToken = `mock-access-${crypto.randomBytes(16).toString("hex")}`;
      const refreshToken = `mock-refresh-${crypto.randomBytes(16).toString("hex")}`;
      accessTokens.set(accessToken, {
        clientId: entry.clientId,
        subject: "mock-user",
        expiresAt: Date.now() + 3600_000,
      });
      refreshTokens.set(refreshToken, { clientId: entry.clientId, subject: "mock-user" });
      return json(res, 200, {
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: 3600,
        refresh_token: refreshToken,
        scope: entry.scope,
      });
    }
    if (grantType === "refresh_token") {
      const entry = refreshTokens.get(params.get("refresh_token") ?? "");
      if (!entry) return json(res, 400, { error: "invalid_grant" });
      const accessToken = `mock-access-${crypto.randomBytes(16).toString("hex")}`;
      accessTokens.set(accessToken, {
        clientId: entry.clientId,
        subject: entry.subject,
        expiresAt: Date.now() + 3600_000,
      });
      return json(res, 200, {
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: 3600,
        refresh_token: params.get("refresh_token") ?? "",
      });
    }
    return json(res, 400, { error: "unsupported_grant_type" });
  }
  if (url.pathname === "/mcp") {
    if (req.method !== "POST") {
      res.writeHead(405, { allow: "POST" });
      return res.end();
    }
    const token = validAccess(req);
    if (!token) return unauthorized(res);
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
    try {
      const result = handleRpc(message, token);
      return json(res, 200, { jsonrpc: "2.0", id: message.id, result });
    } catch (error) {
      return json(res, 200, {
        jsonrpc: "2.0",
        id: message.id,
        error: { code: error.code ?? -32603, message: error.message },
      });
    }
  }
  json(res, 404, { error: "not_found" });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`mock oauth mcp server listening on ${BASE}`);
});
