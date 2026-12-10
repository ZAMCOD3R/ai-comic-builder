# ZAM AI Comic Builder Pro

> **Imagine. Create. Bring Stories to Life.**

ZAM AI Comic Builder Pro is a self-hosted creative studio for turning a compact story idea into an approved narrative, character bibles, illustrated comic pages, editorial storybooks, PDFs, and optional episode videos. AI helps with structure and artwork; deterministic application code owns persistence, layout, exports, and media assembly.

Built with Next.js 16, React 19, TypeScript, Drizzle ORM, SQLite, and server-side adapters for Google Gemini, Groq, and OpenAI.

## Portfolio highlights

**Focus:** AI orchestration, visual editing, structured storytelling and document/media export.

**Release status:** Self-hosted development project. Public hosted demo is not available. See the attribution and verification sections for the distinction between upstream foundations and subsequent enhancements.

## Product preview

| Desktop studio | Responsive studio |
| --- | --- |
| ![AI Comic Builder desktop dashboard](docs/screenshots/dashboard.png) | ![AI Comic Builder mobile dashboard](docs/screenshots/dashboard-mobile.png) |

The screenshots above were captured from the running application on December 9, 2026. They contain local QA projects and masked provider status only.

## What it does

- **Theory to story:** expand a short idea into creative suggestions, a story foundation, characters, factions, and world rules.
- **Character continuity:** maintain approved character identities, aliases, costumes, relations, visual references, and versioned assets.
- **Comic production:** plan issues and pages, generate panels, compose text objects, preview layouts, and export final assets.
- **Editorial storybooks:** assemble structured narrative blocks and export A4 or US Letter PDFs through headless Chromium.
- **Multi-language authoring:** English, Telugu, and Roman Hindi (Hinglish) UI and narrative policies.
- **Provider orchestration:** server-side Gemini, Groq, and OpenAI routing with model selection, health status, caching, and quality modes.
- **Legacy episode studio:** scripts, storyboards, dual keyframe/reference generation modes, and FFmpeg video assembly remain available.

## Architecture

```mermaid
flowchart LR
    UI[Next.js App Router UI] --> API[Route handlers and server services]
    API --> AUTH[Identity and project ownership checks]
    API --> ORCH[AI orchestrator and provider adapters]
    ORCH --> GEMINI[Gemini]
    ORCH --> GROQ[Groq]
    ORCH --> OPENAI[OpenAI]
    API --> DB[Drizzle ORM]
    DB --> SQLITE[(SQLite)]
    API --> MEDIA[Versioned media and uploads]
    MEDIA --> UPLOADS[/Upload serving API/]
    API --> QUEUE[In-process task queue]
    QUEUE --> MEDIA
    API --> PDF[Chromium PDF renderer]
    API --> VIDEO[FFmpeg video assembly]
```

Important boundaries:

- Provider credentials are read on the server and are not stored in browser local storage.
- Project APIs retain user identity and ownership checks.
- Local databases and generated media live outside Git through ignored `data/` and `uploads/` directories.
- Paid generation remains an explicit user action; automated checks do not call provider inference endpoints.

Detailed design is documented in [System Architecture](docs/ARCHITECTURE.md), [AI Pipeline](docs/AI_PIPELINE.md), and [Database Map](docs/DATABASE_MAP.md).

## Technology stack

| Area | Technology |
| --- | --- |
| Web application | Next.js 16.5.1, React 19, TypeScript |
| UI | Tailwind CSS, Base UI, Lucide, Sonner |
| Data | SQLite, Drizzle ORM, better-sqlite3 |
| AI integration | Google Gen AI SDK, AI SDK, OpenAI SDK, Groq-compatible API |
| Documents | Headless Chromium, PDF.js, custom HTML/SVG renderers |
| Video | FFmpeg/FFprobe through fluent-ffmpeg |
| Package management | pnpm 12 with a frozen lockfile and build-script allow-list |

## Local installation

### Prerequisites

- Node.js 22 or newer
- Corepack with pnpm 12
- Chrome or Microsoft Edge for PDF rendering
- FFmpeg and FFprobe for optional video export

### Setup

```powershell
git clone https://github.com/ZAMCOD3R/ai-comic-builder.git
Set-Location ai-comic-builder

corepack enable
pnpm install --frozen-lockfile

Copy-Item .env.example .env.local
New-Item -ItemType Directory -Force data, uploads
pnpm exec drizzle-kit push

pnpm dev
```

Open `http://localhost:3000/en`, `/te`, or `/hi-Latn`.

## Environment configuration

Use [.env.example](.env.example) as the only committed template. Real values belong in `.env.local`, which is ignored by Git and Docker.

| Variable | Purpose | Required |
| --- | --- | --- |
| `DATABASE_URL` | Local SQLite connection | Yes |
| `UPLOAD_DIR` | Generated/uploaded media root | Yes |
| `GEMINI_API_KEY` | Gemini text/image access | For Gemini tasks |
| `GROQ_API_KEY` | Groq text inference | For Groq tasks |
| `OPENAI_API_KEY` | OpenAI text/image access | For OpenAI tasks |
| `DEMO_AUTH_ENABLED` | Development-only passwordless demo gate | No; keep `false` outside local demos |
| `FFMPEG_PATH` | Optional explicit FFmpeg binary path | No |
| `COMIC_RENDER_BROWSER` | Optional Chromium/Edge path | No |

Additional optional provider variables are documented in `.env.example`. Never commit actual keys, databases, uploads, generated renders, or browser profiles.

## Validation commands

```powershell
pnpm install --frozen-lockfile
pnpm audit --prod --audit-level=high
pnpm test
pnpm exec tsc --noEmit
pnpm lint
$env:DISABLE_STANDALONE='1'; pnpm build
```

The smoke suite is local and network-free. It verifies secret masking, language policy normalization, Windows/POSIX upload URLs, and the production-disabled demo-auth boundary.

## Feature status

| Capability | Status |
| --- | --- |
| Theory, story foundation, and character studio | Implemented; browser smoke checked |
| Comic planning, panel composition, and export routes | Implemented; build checked |
| Editorial storybook and PDF workflow | Implemented; requires local Chromium for export |
| Gemini, Groq, and OpenAI adapters/model selection | Implemented; no paid inference was run during release hardening |
| Episode storyboard and FFmpeg video workflow | Preserved; requires local media and FFmpeg |
| Production authentication and multi-tenant deployment | Not provided; development demo auth is not production auth |
| Public hosted demo | Not deployed |

## Known limitations

- Provider availability, quotas, pricing, and model access depend on the user's own accounts.
- SQLite and the local upload directory need persistent storage and backup planning in any hosted environment.
- Long-running generation/export work uses the existing in-process worker; multi-instance deployments need an approved shared-job design.
- Live provider inference was intentionally excluded from automated release checks to avoid cost and data transmission.
- The dependency audit currently retains documented moderate/low transitive findings where forcing incompatible major versions would create greater runtime risk; see [Security Release Notes](docs/GITHUB_SECURITY_RELEASE.md).

## Roadmap

1. Add production-grade authentication, authorization, rate limiting, and usage budgets before a public AI demo.
2. Expand mocked provider contract tests and export fixtures in CI.
3. Replace remaining vulnerable transitive packages when compatible upstream releases are available.
4. Add durable job execution for multi-instance hosting without replacing the local workflow.
5. Continue accessibility and responsive verification across the complete editor surface.

## Safe synchronization

[`scripts/safe-github-sync.ps1`](scripts/safe-github-sync.ps1) runs install, high-severity audit, tests, typecheck, lint, build, staged-path checks, and secret-pattern checks. Commit and push actions require explicit flags; the script never force-pushes and refuses to push unless GitHub CLI confirms the target repository is private.

## License and attribution

This project is derived from [twwch/AIComicBuilder](https://github.com/twwch/AIComicBuilder) and preserves its Apache License 2.0 obligations. See [LICENSE](LICENSE) and [NOTICE](NOTICE) for terms and attribution.

Security reports should follow [SECURITY.md](SECURITY.md). Release history is maintained in [CHANGELOG.md](CHANGELOG.md).
