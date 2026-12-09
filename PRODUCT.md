# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Creators and developers producing multi-episode AI comics and illustrated storybooks locally or on a self-hosted deployment. The immediate operating context is a submission-ready local demonstration used by a creator who needs to move from a short theory to a polished comic/PDF without understanding the underlying provider pipeline.

## Product Purpose

ZAM AI Comic Builder Pro turns a compact story idea into structured narrative, approved character identities, comic artwork, editorial HTML pages, and downloadable PDF/video outputs. Success means a user can reopen a project, understand the current stage, continue safely, and export a real playable or readable artifact without losing prior approved work.

## Positioning

The product keeps story canon, approved character references, generated media versions, and editorial composition as separate persistent layers. AI creates structured narrative and artwork; deterministic application code assembles the final comic, storybook, PDF, and legacy video outputs.

## Operating Context

- Primary journey: demo login, dashboard, project creation, Theory & Analysis, Story Foundation, Characters & Sheets, Comic Studio, Editorial Storybook, PDF preview/export.
- Optional legacy journey: episode/storyboard/video generation and FFmpeg assembly.
- Three server-side provider integrations: Google Gemini, Groq, and OpenAI.
- Local SQLite records and generated upload assets must survive refreshes and failed generation/export attempts.

## Capabilities and Constraints

- Existing Next.js, React, TypeScript, Tailwind, Drizzle/SQLite, provider adapters, character generation, story generation, comic rendering, HTML/PDF export, and video pipeline must be preserved.
- Content language choices are exactly English, Telugu, and Roman Hindi.
- Approved character references condition downstream artwork where the selected provider supports references.
- Paid AI operations are explicit user actions; automated verification must not trigger paid generation without approval.
- Development demo authentication is passwordless only when explicitly enabled and is not production authentication.
- Secrets, local databases, generated uploads, and user content must not be committed or exposed.
- Public deployment requires persistent database/media storage and a compatible Chromium/FFmpeg runtime.

## Brand Commitments

- Product name: ZAM AI Comic Builder Pro.
- Existing restrained coral/orange accent remains recognizable.
- The application should feel like a premium, calm creative studio: precise, modern, responsive, and uncluttered.
- Editorial storybook output remains clean, cinematic, and publication-like.

## Evidence on Hand

- Existing working source and project documentation in this repository.
- Current Character Bible screenshot supplied by the user showing an oversized three-column layout and clipped editor content.
- Existing editorial reference screenshots and locally verified multi-page PDF fixture under `test-results/phase7/`.
- No verified public deployment URL is currently available.

## Product Principles

1. Preserve approved work and make every destructive or paid operation explicit.
2. Keep the current task and next action obvious at every stage.
3. Use AI for creative structure and artwork, deterministic code for composition and export.
4. Prefer fast local feedback, truthful long-running progress, and selective regeneration.
5. Make the primary theory-to-storybook journey polished without removing legacy video capabilities.

## Accessibility & Inclusion

The web interface must provide keyboard focus, semantic labels and status text, adequate contrast, reduced-motion support, responsive layouts from desktop to mobile, and readable English, Telugu, and Roman Hindi typography.
