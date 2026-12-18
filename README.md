# MCPort

**All your MCP servers. One governed endpoint.**

MCPort is the local-first control plane for the Model Context Protocol. It gives every AI client one secure gateway to your local STDIO and remote HTTP servers, so you can connect a server once, decide exactly which tools stay exposed, and keep credentials, data, and audit history on infrastructure you own.

[![CI](https://github.com/M0-AR/mcport/actions/workflows/ci.yml/badge.svg)](https://github.com/M0-AR/mcport/actions/workflows/ci.yml)
[![License: Commercial](https://img.shields.io/badge/license-commercial-blue.svg)](LICENSE)
[![Node.js 20.9+](https://img.shields.io/badge/node-20.9%2B-339933.svg)](https://nodejs.org)
[![Container: GHCR](https://img.shields.io/badge/container-ghcr.io%2Fm0--ar%2Fmcport-2496ED.svg)](https://github.com/M0-AR/mcport/pkgs/container/mcport)

[Live showcase](https://m0-ar.github.io/mcport/preview.html) · [Quick start](#quick-start) · [Documentation](https://github.com/M0-AR/mcport#readme) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

![MCPort dashboard](docs/assets/screens/dashboard.png)

## Why MCPort

Every MCP client normally keeps its own server list, credentials, and idea of which tools are safe. That works for one developer and one laptop. It breaks down the moment a second client, a teammate, or an untrusted automation needs access.

MCPort puts one gateway in front of the sprawl:

- **One endpoint for every server** — point clients at `http://localhost:3000/api/mcp` over Streamable HTTP with a single API key.
- **Local and remote upstreams** — run STDIO commands with arguments and encrypted environment variables, or connect to remote HTTP servers with headers, OAuth, or both.
- **Tool-level control** — discovery caches every tool schema under a namespaced name such as `github__create_issue`; switch individual tools or whole servers on and off without deleting configuration.
- **Drift detection** — schemas and descriptions are hashed on discovery. When an upstream tool changes, MCPort flags it for review instead of changing behavior silently.
- **Encrypted credentials** — server env vars, HTTP headers, OAuth client secrets and tokens, and model provider keys are encrypted at rest with AES-256-GCM.
- **Hashed, revocable API keys** — secrets are shown once and stored as SHA-256 hashes. Keys are scoped to one hub and revocation takes effect immediately.
- **Hubs, teams, and sharing** — isolate servers, keys, members, shares, provider keys, and logs by hub; invite teammates as owner, admin, or member; publish revocable read-only share links.
- **Playground** — call any discovered tool with editable JSON, inspect raw results, and chat with Claude, GPT, or Gemini models using keys stored per hub.
- **Audit trail** — filter gateway calls, playground runs, discovery events, server changes, key events, and errors by level and source.
- **Catalog, files, and notifications** — install catalog servers, rate them, attach hub files and per-server file mappings, import or export server definitions, and keep up with in-app notifications.
- **Local-first defaults** — SQLite lives under `data/` (or `MCPORT_DATA_DIR`). There is no hosted account, external database, or telemetry.

| Servers | Tool discovery |
| --- | --- |
| ![Servers](docs/assets/screens/servers.png) | ![Server detail](docs/assets/screens/server-github.png) |
| **Playground** | **Sharing** |
| ![Playground](docs/assets/screens/playground.png) | ![Sharing](docs/assets/screens/sharing.png) |
| **Teams** | **Audit logs** |
| ![Teams](docs/assets/screens/teams.png) | ![Logs](docs/assets/screens/logs.png) |

![MCPort demo](docs/assets/demo.gif)

## Architecture

```mermaid
flowchart LR
  Client["MCP client<br/>Claude Code · Cursor · SDK"] -->|"Streamable HTTP + Bearer key"| Gateway["MCPort gateway<br/>/api/mcp"]
  Playground["Browser playground<br/>session cookie"] --> Gateway
  Gateway --> Auth["Key auth<br/>hub policy · tool allow list"]
  Auth --> Runtime["MCP runtime<br/>namespace · discovery cache · timeouts"]
  Runtime --> Local["Local STDIO MCP servers"]
  Runtime --> Remote["Remote Streamable HTTP MCP servers"]
  Runtime --> Store["SQLite<br/>servers · tools · keys · logs"]
  Playground --> Models["Model providers<br/>Anthropic · OpenAI · Google"]
  Auth --> Logs["Audit log"]
  Remote --> OAuth["OAuth flows<br/>tokens encrypted"]
```

Every request follows the same path:

1. A client sends Streamable HTTP to `/api/mcp` with `Authorization: Bearer <key>`.
2. MCPort hashes the key, resolves its hub, and checks hub membership, server switches, and the tool allow list.
3. Enabled tools are listed as `<server-slug>__<tool-name>` and forwarded to the configured STDIO process or remote HTTP endpoint.
4. Discovery results, drift flags, and call outcomes are written to the local database and surfaced in the dashboard and logs.

**Stack:** Next.js App Router and React, the Model Context Protocol TypeScript SDK, Better Auth, `better-sqlite3`, Tailwind CSS, and lucide-react.

## Quick start

Requires Node.js 20.9 or newer.

MCPort is free for evaluation, testing, and personal non-commercial use. Production or commercial use requires a paid [commercial license](#license).

```bash
git clone https://github.com/M0-AR/mcport.git
cd mcport
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), create an account, then:

1. Create or select a hub.
2. Open **MCP Servers** and add a STDIO or remote HTTP server, or install one from the **Catalog**. Discovery runs automatically.
3. Open the server to review discovered tools and switch off anything you do not want exposed.
4. Open **API keys**, create a hub-scoped key, and copy the secret while it is shown.
5. Connect a client, or use **Playground** to call a tool or chat with a configured model.

For a production build:

```bash
npm run build
npm start
```

### Explore with seeded demo data

`npm run seed` loads a demo workspace named **Acme Labs** with sample servers, tools, keys, shares, team members, providers, logs, and catalog ratings. It leaves non-demo records alone.

```bash
npm run seed
```

Demo accounts use the password `DemoPass!2026`:

| Email | Role |
| --- | --- |
| `owner@demo.mcport.dev` | Hub owner |
| `admin@demo.mcport.dev` | Admin |
| `member@demo.mcport.dev` | Member |
| `analyst@demo.mcport.dev` | Member |
| `outsider@demo.mcport.dev` | Separate workspace owner |

The seeded read-only share is `demoShareAcmeHubReadOnlyToken2026`, and the demo invite token is `demoInviteAcmeNewcomerToken2026`. The **Live showcase** page signs into the demo owner automatically when served by MCPort; on GitHub Pages it falls back to a running instance that you specify.

## 🌱 Beginner Guide — Read this and you are a professional

You do not need to know the MCP specification by heart to operate a gateway. You need a clear mental model of five moving parts and the security boundaries between them.

You will know more than most interview candidates. If you can explain the request path, tool discovery, keys, hubs, scopes, and audit logs without notes, you can hold your own in a technical conversation about MCP infrastructure.

### 01 — The 60-second mental model

- A **host** is the application you use, such as Claude Code, Cursor, or your own agent.
- Inside the host, an MCP **client** speaks the protocol.
- An MCP **server** exposes **tools** it can run, **resources** it can read, and **prompts** it can offer.
- MCPort is a **gateway**: the host talks to one gateway, and the gateway talks to every upstream server.

Namespaced tool names such as `github__create_issue` prevent collisions when two servers both expose a `create_issue` tool. Isolation between hubs is what keeps two projects from seeing each other's servers, keys, or logs.

### 02 — STDIO versus Streamable HTTP

- **STDIO** servers are child processes. MCPort spawns a command with arguments and environment variables and talks JSON-RPC over stdin/stdout. They inherit your user's permissions, so only add commands you trust.
- **Remote Streamable HTTP** servers are URLs. MCPort reaches them over the network and sends configured headers or an OAuth access token.
- Clients connect to MCPort over **Streamable HTTP** at `/api/mcp`. They do not need to know whether the upstream server is local or remote.

### 03 — Discovery and drift

Discovery asks an upstream server for its tool list, schemas, and descriptions, then stores a namespaced copy locally. Each tool gets a hash of its name, description, input schema, and annotations.

- A new server needs discovery before its tools appear.
- Changed tools are flagged for review, so a provider cannot silently widen or alter a tool contract.
- Disabling a tool or server removes it from the gateway without deleting the cached schema.
- Re-running discovery updates the cache and lets you acknowledge or review drift.

### 04 — Keys, scopes, and least privilege

An MCPort API key is a bearer credential scoped to one hub. The raw secret is shown once; only a SHA-256 hash is stored. Revocation is immediate.

Least privilege means giving each client its own key and disabling every tool that client does not need. A read-only automation should not share a key with an interactive coding assistant, and a contractor's key should be revocable without disturbing anyone else.

### 05 — Hubs, teams, and audit logs

A **hub** is the boundary for servers, API keys, hub files, provider keys, shares, logs, and members. Invite teammates with roles:

- **Owner** — full control, including managing admins and deleting the hub.
- **Admin** — manages servers, keys, invites, shares, and hub settings.
- **Member** — works within the hub without administrative control.

Share links are read-only pages for people who do not need an MCPort account. They expose only the hub or server you choose, never credentials or keys, and can be revoked.

The audit log records gateway calls, playground calls, discovery runs, key events, and errors by level and source. It is the first place to look when a client can call one tool but not another.

### 06 — Self-hosting without surprises

- Keep `data/` (or `MCPORT_DATA_DIR`) private; it holds the SQLite database and any generated secrets.
- Back up the entire data directory while the server is stopped. Restoring only part of it can lose accounts or make encrypted credentials unreadable.
- Set `BETTER_AUTH_SECRET` and `MCPORT_SECRET` explicitly if you need to rotate infrastructure without regenerating secrets; lose them and existing sessions or encrypted credentials cannot be recovered.
- MCPort is designed for localhost. If you expose it on a network, place it behind HTTPS, authentication at the edge if appropriate, and network access controls.
- STDIO servers run with your user's permissions. Treat every server command and every catalog entry as code you are choosing to run.

## Connecting clients

Create a key under **API keys**, then point any Streamable HTTP MCP client at `/api/mcp` with an `Authorization: Bearer <key>` header.

**Claude Code**

```bash
claude mcp add --transport http mcport http://localhost:3000/api/mcp \
  --header "Authorization: Bearer mcport_YOUR_KEY"
```

**JSON client configuration**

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

**TypeScript SDK**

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
await client.close();
```

The in-app **Setup guide** builds snippets using your configured `APP_URL`.

## Configuration

Copy `.env.example` to `.env.local` for local development. All variables are optional.

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_URL` | `http://localhost:3000` | Public URL used for auth callbacks, OAuth redirects, and client snippets. |
| `BETTER_AUTH_URL` | `APP_URL` | Better Auth base URL. Set this when the public URL differs from the bind address. |
| `BETTER_AUTH_SECRET` | generated in `data/auth.secret` | Signing secret for auth sessions. |
| `MCPORT_SECRET` | generated in `data/master.key` | Source for the AES-256-GCM master key that encrypts stored secrets. |
| `MCPORT_DATA_DIR` | `./data` | Directory for the SQLite database and generated key files. |
| `MCPORT_SERVERS_CWD` | process working directory | Working directory used when spawning STDIO servers. |
| `MCPORT_CONNECT_TIMEOUT_MS` | `90000` | Timeout for upstream connections and discovery runs. |
| `MCPORT_CALL_TIMEOUT_MS` | `120000` | Timeout for upstream tool calls. |

When secrets are not provided, MCPort generates random values on first start and writes them to the data directory with restricted permissions.

## Deployment

### Docker

Build and run with a persistent volume:

```bash
docker build -t mcport .
docker run --rm -p 3000:3000 -v mcport-data:/data mcport
```

Or use Compose:

```bash
docker compose up --build
```

The image runs the Next.js standalone server as a non-root user and stores all state in `/data`. Set `APP_URL` and `BETTER_AUTH_URL` to the address clients use when you deploy behind a proxy or custom domain.

### Published image

Tags pushed to this repository publish a multi-platform container to GitHub Container Registry:

```bash
docker run --rm -p 3000:3000 -v mcport-data:/data \
  ghcr.io/m0-ar/mcport:latest
```

### Showcase on GitHub Pages

The static showcase is published at [m0-ar.github.io/mcport/preview.html](https://m0-ar.github.io/mcport/preview.html). The page needs no backend: its interactive demo is a browser-only sandbox with sample Acme Labs data, alongside the architecture walkthrough, quiz, and 3D learning lab.

## Security

- API keys are stored as SHA-256 hashes and shown once.
- Server env vars, HTTP headers, OAuth tokens, and model provider keys are encrypted with AES-256-GCM before storage and never returned by the API.
- Session checks guard app routes and hub-scoped records; hub roles gate administrative actions.
- Share links are read-only, scoped to a hub or server, and revocable.
- MCPort does not phone home and has no external database.
- STDIO servers run as child processes with your permissions. Only add commands you trust.

Please report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## Testing

```bash
npm run lint
npm run typecheck
npm test
npm run test:coverage
npm run test:e2e
```

- Unit tests use Vitest with coverage for database, encryption, gateway, keys, hubs, sharing, teams, providers, files, and notifications.
- End-to-end tests use Playwright against a production build and a seeded database, covering API flows, UI flows, and accessibility checks with axe.
- The E2E suite starts its own app server and local mock upstream services on isolated ports.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md), open an issue for substantial changes, and run the verification commands before opening a pull request. By contributing, you agree to the contribution terms in [CONTRIBUTING.md](CONTRIBUTING.md) and to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## FAQ

**Does MCPort replace MCP servers?**

No. It sits in front of them. Existing STDIO and remote HTTP MCP servers keep doing their own work; MCPort adds shared authentication, policy, discovery, encryption, and audit logs.

**Does MCPort call home or require a hosted account?**

No. It runs entirely on your machine or server, stores data in SQLite, and sends no telemetry. The only outbound connections are the upstream servers, OAuth providers, and model providers you configure.

**Can several people share one MCPort instance?**

Yes. Hubs isolate workspaces, owners and admins manage members and invites, and read-only share links let people view a hub or server without an account or API key.

**Which clients work with the gateway?**

Any client that supports Streamable HTTP MCP servers with custom request headers.

**Can I run it in production?**

Yes, with a paid commercial license and the same care as any self-hosted service: persistent volume, HTTPS reverse proxy, backups, explicit secrets, and network restrictions. The defaults are tuned for a trusted operator on localhost.

**How do I back up everything?**

Stop the server and copy the whole data directory. It contains the SQLite database plus any generated auth and encryption secrets.

## License

MCPort is proprietary software licensed under the [MCPort Commercial License](LICENSE).

- Free for evaluation, testing, and personal non-commercial use.
- Production and commercial use require a paid commercial license.
- For licensing questions, contact [M0-AR](https://github.com/M0-AR).

© 2026 M0-AR. All rights reserved.
