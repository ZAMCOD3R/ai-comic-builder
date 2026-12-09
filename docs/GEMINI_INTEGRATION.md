# Triple-AI & Google Gemini Integration Report

## 1. Security Architecture

- API credentials (`GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENAI_API_KEY`) live **only** in server `.env.local` (ignored by `.gitignore`).
- Frontend UI components read masked summaries from `GET /api/ai/status` (`Server configured (•••xxxx)`), never receiving raw keys.
- `src/stores/server-ai-store.ts` and `src/hooks/use-model-guard.ts` allow fresh browser sessions to use server-configured providers seamlessly without forcing manual browser localStorage configuration.

## 2. Task-Based Orchestration (`src/lib/ai/orchestrator.ts`)

| `AITaskType` | Default Primary | Default Model | Automatic Fallback |
|---|---|---|---|
| `fast_parse`, `character_extract`, `world_build`, `dialogue_write`, `qc_analysis` | Groq Cloud | `openai/gpt-oss-120b` | Google Gemini |
| `narrative_expansion`, `creative_suggestions`, `storybook_plan` | Google Gemini | `gemini-3.5-flash-lite` | Groq Cloud |
| `image_generation`, `reference_sheet` | Google Gemini / OpenAI (or client override) | `gemini-3.1-flash-image` / `gpt-image-2` | Explicit client config |

## 3. Gemini Provider Fixes (`src/lib/ai/providers/gemini.ts`)

- Replaced stale legacy default with current Gemini models (`gemini-3.5-flash-lite` / `gemini-3.5-flash` verified via `/v1beta/models` probe; note `gemini-2.5-flash` returned `404` on this account tier).
- Cleaned legacy Chinese character-consistency prompt instructions into English multi-view consistency rules.
- Added `responseMimeType: "application/json"` when `responseFormat: "json"` is passed, plus `imageConfig: { aspectRatio }` and `responseModalities: ["IMAGE", "TEXT"]` for Gemini image requests.
- Raised JSON output budgets (`6144–8192` tokens) across `analyzer.ts`, `story-generator.ts`, `character-intelligence.ts`, `suggestions.ts`, `world-builder.ts`, and `planner.ts` so Telugu Unicode (`te`) and reasoning models do not truncate mid-JSON.

## 4. Verified Live Provider Status (Observed Empirically)

- **Groq Cloud:** `connectionVerified: true`, `textVerified: true` (`openai/gpt-oss-120b`, HTTP `200 OK`).
- **Google Gemini:** `connectionVerified: true`, `textVerified: true` (`gemini-3.5-flash-lite`, HTTP `200 OK`). Live image generation endpoints (`gemini-3.1-flash-image`, `gemini-2.5-flash-image`, `gemini-3-pro-image`) returned **`429` quota exceeded** on the current API tier.
- **OpenAI:** `connectionVerified: true` (`/v1/models` HTTP `200 OK`). Live completion returned **`429` no remaining credits** on the current account.
- **Settings Status Dashboard (`src/components/settings/provider-health-cards.tsx`):** Separates `Connection`, `Text`, and `Image` checks honestly and surfaces real `429`/`503` quota errors rather than faking green status.
