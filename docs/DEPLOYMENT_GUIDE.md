# Deployment Guide — ZAM AI Comic Builder

**Target Stack:** Next.js `16.1.6` (App Router + Node.js runtime instrumentation worker), SQLite (`better-sqlite3`), FFmpeg/FFprobe, `pnpm` v12+

---

## 1. Prerequisites

| Dependency | Verified Version | Purpose |
|---|---|---|
| Node.js | `v24.22.1` (Node `20+` compatible per `Dockerfile`) | Runtime & Next.js server (`--experimental-strip-types` tests supported on Node 24) |
| pnpm | `v12+` (via `corepack`) | Package & workspace management (`never` mix `npm` or `yarn`) |
| FFmpeg & FFprobe | `9.0.2-full_build-www.gyan.dev` (Windows) / `ffmpeg` APK (Alpine Linux) | Shot probing, H.264/AAC normalization, xfade/concat, subtitle burn, BGM mixing |
| C++ Build Tools (source install) | Native toolchain | Rebuilding native `better-sqlite3` addon if prebuilds are unavailable |

---

## 2. Environment Configuration

Copy `.env.example` to `.env` (never commit `.env` or API secrets):

```env
DATABASE_URL=file:./data/aicomic.db
UPLOAD_DIR=./uploads
# Optional host-level overrides (users can also configure providers inside /settings UI)
OPENAI_API_KEY=
```

Ensure persistent runtime directories exist and are excluded from version control:
- `./data` (SQLite database + WAL/SHM files)
- `./uploads` (uploaded character/costume references, BGM audio, generated frames/clips, assembled MP4/SRT exports)

On startup (`src/instrumentation.ts`), the Node server automatically executes SQLite migrations (`./drizzle`), creates the 14 performance indexes (`ensurePerformanceIndexes`), registers pipeline handlers, and starts the polling task worker (`2000 ms`).

---

## 3. Production Build & Run Instructions

### A. Docker / Linux (Recommended for Production Hosting)
`d:\Project_Comi\Dockerfile` uses `node:20-alpine`, installs `ffmpeg` and `font-noto-cjk`, runs `pnpm build` (with `output: "standalone"` enabled by default in `next.config.ts`), and launches `.next/standalone/server.js`:

```bash
docker build -t zam-ai-comic-builder .
docker run -d \
  -p 3000:3000 \
  -v $(pwd)/data:/app/data \
  -v $(pwd)/uploads:/app/uploads \
  --name zam-comic-builder \
  zam-ai-comic-builder
```

### B. Windows Local Production Start (Without Developer Mode Symlinks)
Because Next.js `output: "standalone"` creates pnpm symlinks that hit `EPERM: operation not permitted` on standard non-elevated Windows shells, `next.config.ts` supports disabling standalone packaging via `DISABLE_STANDALONE=1`:

```powershell
New-Item -ItemType Directory -Force data, uploads
pnpm install --frozen-lockfile
$env:DISABLE_STANDALONE='1'
pnpm build
pnpm start
```

> Keep `$env:DISABLE_STANDALONE='1'` set for **both** `pnpm build` and `pnpm start` on Windows so `next start` runs cleanly with zero standalone-mode warning. To test standalone mode on Windows, enable Windows Developer Mode or run in an elevated shell without `DISABLE_STANDALONE`.

---

## 4. Database Initialization, Backup & Recovery

- **Schema Initialization / Migration:** Automatic at Node startup via `src/instrumentation.ts`, or run manually:
  ```powershell
  New-Item -ItemType Directory -Force data
  pnpm exec drizzle-kit push
  ```
- **Online Backup (Safe with WAL mode):**
  1. Quiesce active export tasks or stop the server cleanly.
  2. Back up `data/aicomic.db` (together with `-wal`/`-shm`, or run SQLite `.backup`) and archive `./uploads` together so database asset pointers match media files on disk.
- **Recovery / Rollback:** Stop the server, restore matching `data/` + `uploads/` snapshots, and restart. Do not restore `data/aicomic.db` without its matching `uploads/` directory.

---

## 5. Reverse Proxy & Network Hardening (If Exposed Beyond Localhost)

**CRITICAL:** Before exposing port `3000` to any untrusted network:
1. Upgrade `next` (`>=16.4.1`) and remediate `pnpm audit` critical advisories (with owner sign-off).
2. Place behind TLS (`HTTPS`) and an authenticating reverse proxy (or add signed server-side sessions) so `x-user-id` / `ai_comic_uid` headers cannot be forged by external clients.
3. Restrict `/api/models/list` from reaching internal LAN services (`127.0.0.1`, RFC1918) unless explicitly needed.
4. Configure proxy timeouts `>= 120s` and upload body limits `>= 55MB` to accommodate 50MB BGM audio uploads.
