# Changelog

All notable changes to MCPort are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-18

### Added

- Local-first MCP gateway with a single Streamable HTTP endpoint at `/api/mcp`.
- STDIO and remote Streamable HTTP upstream server configuration with encrypted environment variables, headers, and OAuth tokens.
- Tool discovery, namespaced tool names, per-tool and per-server enable controls, schema hashing, and drift review.
- Hub-scoped API keys stored as SHA-256 hashes and revoked immediately.
- Hubs, team membership roles, expiring invite links, and revocable read-only share links.
- Playground for calling discovered tools with editable JSON and chatting with Anthropic, OpenAI, or Google models using hub-scoped provider keys.
- Audit logs for gateway calls, playground runs, discovery events, key changes, and errors.
- Server catalog with ratings, file panels with server file mappings, server import and export, and in-app notifications.
- Responsive web interface with dashboard, servers, keys, teams, sharing, hubs, providers, playground, catalog, logs, notifications, and setup guide pages.
- Public documentation, pricing, privacy, terms, contact, and commercial disclosure pages.
- Seed script with the Acme Labs demo workspace and demo accounts.
- Public showcase page with an interactive product demo, architecture map, 3D learning lab, quiz, and beginner guide.
- GitHub Pages showcase workflow, CI workflow, multi-platform container publishing workflow, Dockerfile, and Compose file.
- Unit tests with coverage, Playwright API and UI tests, and axe accessibility checks.

### Security

- AES-256-GCM encryption for stored credentials and provider keys.
- Better Auth email/password sessions with hub-scoped authorization checks.
- Security headers, same-origin framing policy, and operator hardening documentation.
