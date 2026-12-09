# Security Policy

## Supported version

Security fixes are applied to the current `main` branch while the project prepares its first release.

## Reporting a vulnerability

Do not open a public issue containing credentials, exploit payloads, private project data, or user media. Use GitHub's private vulnerability reporting/security-advisory flow for this repository. Include:

- affected route, module, and version;
- reproducible steps with sensitive values removed;
- expected and observed behavior;
- practical impact and any known mitigation.

## Secrets and user data

- Provider keys belong only in local/server environment files.
- `.env*` files other than `.env.example`, SQLite databases, `uploads/`, and generated renders must never be committed.
- Rotate any credential that was pasted into a chat, terminal log, issue, or commit, even if it was later removed.
- Do not use real provider keys in automated tests or pull-request workflows.

## Deployment boundary

The development demo-login mode is not production authentication. A public deployment requires production authentication, authorization, rate limiting, provider usage limits, persistent storage, backups, and monitoring.
