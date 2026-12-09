# Code Patterns — ZAM AI Comic Builder

## Architecture

- **App Router + i18n:** Pages live under `src/app/[locale]/`; API endpoints live under `src/app/api/`.
- **Pipeline & AI isolation:** AI provider adapters live in `src/lib/ai/providers/`, prompt templates in `src/lib/ai/prompts/`, and pipeline stage handlers in `src/lib/pipeline/`.
- **State management:** Zustand stores in `src/stores/` (`project-store`, `episode-store`, `model-store`, `agent-store`, `prompt-template-store`).

## Data And State

- **DB access:** Import `db` from `@/lib/db` and tables from `@/lib/db/schema`. Do not instantiate `better-sqlite3` directly outside `src/lib/db/index.ts`.
- **Shot assets:** Read/write active shot images and videos through `shot_assets` helpers (`src/lib/shot-asset-utils.ts`) rather than legacy flat columns.
- **API calls:** Client components use `apiFetch` (`src/lib/api-fetch.ts`) so `x-user-id` is consistently attached.

## Errors And Validation

- Validate payloads in API route handlers and return clean HTTP status codes (`400`, `403`, `404`, `500`) without leaking API keys or stack internals to the client.
- Keep `src/lib/ai/setup.ts` and `src/instrumentation.ts` resilient when optional provider API keys are absent.
