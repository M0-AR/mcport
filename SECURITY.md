# Security Policy

## Supported versions

Security fixes are applied to the latest released version on `main`. Older releases are not guaranteed to receive patches.

| Version | Supported |
| --- | --- |
| 1.x | Yes |
| < 1.0 | No |

## Reporting a vulnerability

Do not open a public issue, discussion, or pull request for a suspected vulnerability.

Report it privately through GitHub Security Advisories:

https://github.com/M0-AR/mcport/security/advisories/new

Include, when possible:

- A description of the issue and its impact.
- Steps to reproduce or a proof of concept.
- Affected version, commit, or configuration.
- Any suggested mitigation.

Please avoid including real secrets, production database contents, or third-party credentials in your report. Maintainers will acknowledge the report as soon as practical, investigate, and coordinate disclosure with you before publishing details.

## Scope

MCPort is self-hosted infrastructure. In scope are vulnerabilities in MCPort's code and default configuration, including:

- Authentication or session bypass.
- Hub isolation failures or unauthorized access to another hub's records.
- Privilege escalation between owner, admin, and member roles.
- Exposure of API keys, upstream credentials, OAuth tokens, provider keys, or generated secrets.
- Gateway policy bypass, such as calling a disabled tool or reaching an unauthorized server.
- Share-link or invite-token security issues.
- Injection, path traversal, or unsafe file handling in MCPort routes.
- Security flaws in the showcase page or documentation that could affect users.

Out of scope are issues that require a compromised host, a malicious MCP server the operator deliberately added, missing hardening of a third-party reverse proxy, or vulnerabilities in upstream dependencies without a demonstrated impact on MCPort. Please report those to the relevant project.

## Operator guidance

- Run MCPort on localhost unless you have placed it behind HTTPS and appropriate network access controls.
- STDIO servers execute with the permissions of the MCPort process. Only add commands you trust.
- Back up the data directory, keep it private, and protect any configured `BETTER_AUTH_SECRET` and `MCPORT_SECRET`.
- Keep Node.js, dependencies, and container images up to date.
- Use separate hub-scoped API keys for different clients and revoke keys that are no longer needed.
