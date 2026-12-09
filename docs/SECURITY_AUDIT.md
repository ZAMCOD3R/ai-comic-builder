# Security Audit Report — ZAM AI Comic Builder

**Audit Date:** 2026-12-07  
**Target Codebase:** `d:\Project_Comi` (`next@16.1.6`, SQLite + Drizzle ORM)  
**Deployment Context Evaluated:** Local / Single-Creator Host vs. Public Internet / Multi-Tenant Hosting

---

## 1. Security Improvements Implemented (Phase 5)

| Area | Vulnerability Found | Remediation Applied | Verification |
|---|---|---|---|
| Project Agent Bindings (`/api/projects/[id]/agent-bindings`) | `GET` and `PUT` lacked `assertProjectOwnership`; any user knowing `projectId` could read or overwrite agent bindings and bind another user's `agentId`. | Enforced `assertProjectOwnership` on `GET` & `PUT`; `PUT` verifies `agentId` belongs to `userId` (`agents.userId`). | `404` confirmed for cross-user `GET`, `PUT`, and foreign `agentId`. |
| Agent Credentials (`/api/agents`, `/api/agents/[id]`, `agent-section.tsx`) | API returned full plaintext `apiKey` in JSON responses and accepted empty `userId`; blank edit risked erasing/exposing secrets. | Added `sanitizeAgentRow`/`maskApiKey` (`src/lib/mask-secret.ts`), rejected empty `userId` (`401`), and preserved stored `apiKey` when blank on `PATCH`. | Verified response redaction (`sk-1••••cdef`) & DB key preservation. |
| Prompt Preset Apply (`/api/prompt-presets/[presetId]/apply`) | Allowed empty `userId` and skipped `assertProjectOwnership` when `scope === "project"`. | Enforced `401` on empty `userId`, validated `scope`, required `projectId` + `assertProjectOwnership` for project scope. | Cross-user apply rejected with `404`. |
| Missing Empty-`userId` Checks | `/api/projects`, `/api/prompt-presets*`, and `/api/prompt-templates*` queried/inserted with `userId === ""` when `x-user-id` was absent. | Added explicit `if (!userId) return 401` guards across affected endpoints. | `401` verified on unauthenticated API calls. |
| Model Discovery SSRF (`/api/models/list`) | Accepted arbitrary schemes/URLs (including cloud metadata IPs) with no request timeout. | Validated `http:`/`https:`, rejected `169.254.*`, `metadata.google.internal`, `metadata`, `100.100.100.200`, `0.0.0.0`, `*.internal`, and added `10s` `AbortSignal.timeout`. | `400` verified for all 5 metadata/file probes; mock OpenAI `/v1/models` (`200`) still works. |
| Upload Validation & Serving | Prior fixes checked during audit. | Confirmed `validateImageUpload` (10MB, PNG/JPG/WebP), `validateAudioUpload` (50MB), and `isSafeUploadPath` root containment on `/api/uploads/[...path]` & `/api/projects/[id]/download`. | SVG rejected (`400`), traversal (`..%2F`, `%2e%2e`) rejected. |

---

## 2. Dependency Vulnerability Audit (`pnpm audit`)

Executed `pnpm audit --audit-level=moderate` cleanly (exit code `1` due to advisories):

- **Total Vulnerabilities:** `215` (`7 critical`, `89 high`, `105 moderate`, `14 low`)

### Critical Advisories Directly Observed (`pnpm audit --json`)

| Advisory ID | Package | Severity | Issue Summary | Patched Version |
|---|---|---|---|---|
| `GHSA-p293-qw3h-jr36` | `next` (`16.1.6`) | Critical | Unauthenticated RCE on Windows-hosted servers | `>=16.3.3` |
| `GHSA-2xp9-vwfh-vxw4` | `next` (`16.1.6`) | Critical | Unauthenticated RCE in Image Optimization API (AVIF) | `>=16.3.3` |
| `GHSA-2464-fhr4-w9xw` | `next` (`16.1.6`) | Critical | Unauthenticated RCE in Image Optimization API (SVG) | `>=16.4.1` |
| `GHSA-673q-mjm6-r5xr` | `next` (`16.1.6`) | Critical | Unauthenticated RCE in `use cache` typed arrays | `>=16.4.1` |
| `GHSA-jqcg-44mw-7w3h` | `proxy-addr` | Critical | IP spoofing via IPv4-mapped IPv6 trust subnet | `>=2.0.8` |
| `GHSA-xq3m-2v4x-88gg` | `protobufjs` | Critical | Arbitrary code execution | `>=7.5.5` |
| `GHSA-ghv9-86vm-4v8m` | `cross-spawn` | Critical | Command injection on Windows spawning batch files | `>=7.1.0` |

Representative high-severity advisories observed include `drizzle-orm` (`GHSA-gpj5-g38j-94v9`, SQL identifier escaping, patched `>=0.45.2`), `next` (`GHSA-q4gf-8mx6-v5v3`, `GHSA-8h8q-6873-q5fj`), `@xmldom/xmldom`, `lodash`, `path-to-regexp`, and `picomatch`.

> **Dependency Policy:** Per `AGENTS.md` baseline rules, dependencies were **not** upgraded automatically during Phase 5. An explicit `next` upgrade (`>=16.4.1`) and transitive lockfile refresh are required before public deployment.

---

## 3. Architectural Risk Analysis & Release Blockers

| Risk | Severity | Details & Recommendation |
|---|---|---|
| **Self-Asserted User Identity (`x-user-id` / `ai_comic_uid`)** | **Critical (Public Hosting)** / **Acceptable (Local Single-User)** | `src/lib/get-user-id.ts` reads the client-supplied `x-user-id` header (`src/lib/api-fetch.ts`) without a signed session cookie, JWT, or server-side auth provider. Anyone who knows or guesses another `userId` could forge `x-user-id`. **Blocker for public multi-tenant hosting** — add cryptographic session authentication (e.g., NextAuth/Lucia + `HttpOnly` signed cookies) or put behind a reverse proxy enforcing authentication before internet exposure. |
| **Critical Dependency Advisories (`next@16.1.6`)** | **Critical (Public Windows/Internet Hosting)** | Windows-hosted RCE (`GHSA-p293-qw3h-jr36`) and Image Optimization RCEs require upgrading `next` (`>=16.4.1`) + running `pnpm update` cleanly after user approval. |
| **Plaintext SQLite Storage for Agent Keys** | **Medium** | `agents.api_key` is stored unencrypted in SQLite so background pipelines can call user-configured endpoints; while masked on API read, host filesystem access exposes `data/aicomic.db`. Ensure strict OS file permissions (`0600` on Linux) or envelope encryption (`AES-256-GCM`) for hosted deployments. |
| **`/api/uploads/[...path]` Read Access & Localhost Model Fetch** | **Low–Medium** | Uploaded files under `./uploads` are served unauthenticated by unguessable project/ID filenames with `isSafeUploadPath` containment; `/api/models/list` intentionally permits `127.0.0.1`/`localhost` so local Ollama/vLLM servers work while blocking cloud metadata IPs. If exposing publicly, block RFC1918/loopback ranges in `/api/models/list` unless explicitly allowlisted and add auth cookies for private uploads. |
| **Prompt/Markdown Output Rendering** | **Low** | No `dangerouslySetInnerHTML` XSS bypass introduced; uploaded SVGs are rejected at upload routes. |
