# Contributing to MCPort

Thanks for helping improve MCPort. Bug reports, documentation fixes, tests, and focused features are all welcome.

## Before you start

- Search existing issues and pull requests before opening a new one.
- Open an issue first for substantial features or refactors so the design can be discussed.
- Report security vulnerabilities privately as described in [SECURITY.md](SECURITY.md), never in a public issue.
- Keep changes focused. Unrelated refactors make review slower and risk regressions.

## Development setup

MCPort requires Node.js 20.9 or newer.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and create an account. To work with seeded data instead, run:

```bash
npm run seed
```

The seeded demo accounts are documented in the [README](README.md#explore-with-seeded-demo-data).

## Verification

Run the relevant checks before opening a pull request:

```bash
npm run lint
npm run typecheck
npm test
npm run test:coverage
npm run test:e2e
```

`npm run test:e2e` builds the production app and starts isolated test servers with local mock upstream services. Playwright browsers can be installed with `npx playwright install chromium`. If you add routes, API behavior, or user-visible workflows, add or update tests for them.

## Code guidelines

- Match the existing TypeScript, React, and Tailwind conventions.
- Keep API handlers small and route business logic through `src/lib/`.
- Validate user input, scope every tenant record to a hub, and check roles before administrative actions.
- Never return decrypted credentials or raw API keys from an API.
- Store secrets with the existing encryption helpers and API keys as hashes.
- Avoid adding network calls or telemetry without an explicit product decision.
- Keep accessibility in mind: semantic elements, labels, keyboard behavior, focus management, and readable contrast.

## Pull requests

A useful pull request includes:

- A short summary of the problem and the chosen solution.
- Notes on schema, API, security, or deployment impact.
- The commands you ran and their results.
- Screenshots for visible interface changes.
- Focused commits with clear messages.

Maintainers may request changes or ask for a smaller scope.

MCPort is proprietary software. By contributing, you agree that your contributions are licensed to M0-AR under the [MCPort Commercial License](LICENSE), including the right for M0-AR to use, reproduce, modify, distribute, and commercialize them, and that you will follow the [Code of Conduct](CODE_OF_CONDUCT.md). Only submit work you have the right to contribute.
