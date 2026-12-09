# API Credit Optimization

## Implemented behavior

- Dashboard and Settings expose one persisted `Draft Preview` / `Final Quality` preference.
- The preference is included with model configuration sent by existing UI calls.
- Server-managed routing uses lower-cost verified defaults in Draft mode and quality-first defaults in Final mode.
- Explicit user-selected provider/model configuration remains authoritative and is never silently replaced by the preference.
- Existing input-hash cache/deduplication prevents identical in-flight/repeated text requests from being charged twice where supported.
- Provider status GET calls inspect configuration only; they do not run paid inference.

## Current routing

- Draft fast tasks: Groq fast model when available; otherwise Gemini Flash-Lite/OpenAI mini path.
- Final fast tasks: full Groq text model or Gemini Pro text path.
- Draft narrative tasks: Gemini Flash-Lite (with existing compatible fallback behavior).
- Final narrative tasks: Gemini Pro text model or full Groq/OpenAI text path.

## Guardrails

- No provider connectivity or generation test was called during this UI pass.
- Generation buttons remain explicit user actions.
- Image quality routing is unchanged because current verified Gemini draft/final image defaults resolve to the same supported model.
