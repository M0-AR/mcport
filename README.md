# MCPort

A local-first MCP gateway: register your stdio and remote HTTP MCP servers once, control which tools are exposed, and connect any MCP client to a single endpoint with one API key.

MCPort stores everything on your machine in SQLite. There is no hosted service, no telemetry, and no external database.

## Features

- **One endpoint for every server** — point clients at `http://localhost:3000/api/mcp` (Streamable HTTP) instead of managing a config per client.
- **stdio and remote HTTP servers** — run a local command with arguments and env vars, or connect to a remote Streamable HTTP URL with auth headers.
- **Tool discovery and drift detection** — discovery hashes each tool's schema and description. If an upstream tool changes, it is flagged for review until you acknowledge it.
- **Per-tool controls** — enable or disable individual tools, or disable a whole server. Names are exposed as `<server-slug>__<tool-name>` so they never collide.
- **Encrypted credentials** — server env vars and headers are stored with AES-256-GCM and never returned by the API; only key names are shown.
- **API keys** — keys are stored as SHA-256 hashes, shown once at creation, and can be revoked immediately.
- **Logs** — a local audit trail of gateway calls, playground calls, discovery runs, server changes, and key events, filterable by level and source.
- **Playground** — call any discovered tool with editable JSON arguments and inspect the raw result.

## Quick start

Requires Node.js 20.9 or newer.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), create an account, then:

1. Go to **Servers** and add a server (stdio or HTTP). Discovery runs automatically.
2. Review the discovered tools and disable anything you do not want exposed.
3. Go to **API keys**, create a key, and copy the secret while it is shown.
4. Open **Setup guide** for ready-to-copy client snippets, or use the examples below.

For a production build:

```bash
npm run build
npm start
```

## Environment variables

All variables are optional. Copy `.env.example` to `.env.local` to set them.

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_URL` | `http://localhost:3000` | Public URL used for auth callbacks and client snippets. |
| `BETTER_AUTH_URL` | `APP_URL` | Better Auth base URL. Set this if you run on a different host or port. |
| `BETTER_AUTH_SECRET` | generated in `data/auth.secret` | Signing secret for auth sessions. |
| `MCPORT_SECRET` | generated in `data/master.key` | Source for the AES-256-GCM master key that encrypts server secrets. |
| `MCPORT_DATA_DIR` | `./data` | Directory for the SQLite database and generated key files. |
| `MCPORT_SERVERS_CWD` | process working directory | Working directory used when spawning stdio servers. |
| `MCPORT_CONNECT_TIMEOUT_MS` | `90000` | Timeout for connecting to upstream servers and running discovery. |
| `MCPORT_CALL_TIMEOUT_MS` | `120000` | Timeout for upstream tool calls. |

If `BETTER_AUTH_SECRET` and `MCPORT_SECRET` are not set, MCPort generates random values on first start and writes them to `data/` with restricted permissions. Back up `data/` if you need to keep existing accounts, servers, and encrypted secrets.

## Adding servers

**stdio** — a command MCPort spawns and talks to over stdin/stdout:

- Command: e.g. `npx`
- Arguments, one per line: e.g. `-y` then `@modelcontextprotocol/server-filesystem` then `/path/to/workspace`
- Environment variables in `KEY=value` form (optional). These are encrypted at rest.
- The server runs in `MCPORT_SERVERS_CWD` (or the app's working directory), so use absolute paths where possible.

**HTTP** — a remote Streamable HTTP MCP endpoint:

- URL: e.g. `https://example.com/mcp`
- Headers in `Name: value` form (optional), such as `Authorization: Bearer ...`. Headers are encrypted at rest.

After adding a server, discovery runs and lists its tools. Use **Discover tools** on the server page to re-run discovery; changed tools are flagged until you acknowledge them.

## Connecting clients

The gateway endpoint is `http://localhost:3000/api/mcp` and uses Streamable HTTP. Every request needs an `Authorization: Bearer <key>` header with a key created on the **API keys** page.

**Claude Code (CLI)**

```bash
claude mcp add --transport http mcport http://localhost:3000/api/mcp \
  --header "Authorization: Bearer mcport_YOUR_KEY"
```

**Claude Code project config (`.mcp.json`)**

```json
{
  "mcpServers": {
    "mcport": {
      "type": "http",
      "url": "http://localhost:3000/api/mcp",
      "headers": {
        "Authorization": "Bearer mcport_YOUR_KEY"
      }
    }
  }
}
```

**Cursor (`.cursor/mcp.json` or `~/.cursor/mcp.json`)**

```json
{
  "mcpServers": {
    "mcport": {
      "url": "http://localhost:3000/api/mcp",
      "headers": {
        "Authorization": "Bearer mcport_YOUR_KEY"
      }
    }
  }
}
```

**JavaScript / TypeScript SDK (`@modelcontextprotocol/client`)**

```ts
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";

const client = new Client({ name: "my-client", version: "1.0.0" });
const transport = new StreamableHTTPClientTransport(
  new URL("http://localhost:3000/api/mcp"),
  {
    requestInit: {
      headers: { Authorization: "Bearer mcport_YOUR_KEY" },
    },
  },
);

await client.connect(transport);
const { tools } = await client.listTools();
console.log(tools.map((tool) => tool.name));

const result = await client.callTool({
  name: tools[0].name,
  arguments: {},
});
console.log(result);
await client.close();
```

Any other client that supports Streamable HTTP MCP servers with custom headers works the same way. The in-app **Setup guide** builds these snippets using your configured `APP_URL`.

## How tools are exposed

- Tool names on the gateway are `<server-slug>__<tool-name>`, e.g. `filesystem__read_file`.
- A tool is listed and callable only when both the server and the tool are enabled.
- `tools/list` returns only enabled tools. Calling a disabled or unknown name returns an MCP "tool not found" error.
- Disabling a tool or server does not delete its configuration; re-enable it at any time.
- The playground can call disabled tools directly for testing, and marks those calls as `playground` in the logs.

## Security notes

- MCPort is meant to run on localhost. If you expose it on a network, put it behind HTTPS and restrict access at the network layer.
- API keys are shown once and stored as SHA-256 hashes. Revocation takes effect immediately.
- Server env vars and headers are encrypted at rest with AES-256-GCM. The API returns only key names, never values.
- Keep the `data/` directory private: it contains the SQLite database and, unless you set the env vars, the generated auth secret and master key.
- Stdio servers run as child processes with your user's permissions. Only add commands you trust.

## Data and backups

Everything lives in `data/` (or `MCPORT_DATA_DIR`):

- `mcport.db` — SQLite database (users, sessions, hub, servers, tools, API keys, logs)
- `auth.secret` and `master.key` — generated only if the corresponding env vars are unset

To back up MCPort, stop the server and copy the whole data directory. If you provide `BETTER_AUTH_SECRET` and `MCPORT_SECRET` yourself and lose them, existing sessions and encrypted server credentials cannot be recovered.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm start` | Serve the production build |
| `npm run lint` | Run ESLint |

## Tech stack

- [Next.js](https://nextjs.org) (App Router) and React
- [better-auth](https://www.better-auth.com) for email/password sessions
- [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) for local SQLite storage
- [Model Context Protocol TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) (`@modelcontextprotocol/server`, `@modelcontextprotocol/client`, `@modelcontextprotocol/node`)
- Tailwind CSS and lucide-react

## License

MIT — see [LICENSE](LICENSE).
