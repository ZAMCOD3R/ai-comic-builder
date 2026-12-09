# Changelog

All notable changes to ZAM AI Comic Builder Pro are documented here.

## [Unreleased]

### Security

- Keep the GitHub repository private while release remediation is reviewed.
- Add CI and an explicit-flag-only synchronization script; neither workflow publishes artifacts automatically.

## [0.1.0] - 2026-12-09

### Added

- Theory-to-comic, character bible, comic studio, editorial storybook, PDF, and preserved episode-video workflows.
- English, Telugu, and Roman Hindi authoring support.
- Server-side Gemini, Groq, and OpenAI orchestration.
- Network-free smoke tests for credential masking, language policy, upload URL normalization, and demo-auth boundaries.
- Professional release documentation, application screenshots, Apache-2.0 attribution, and security guidance.

### Security

- Upgrade Next.js from 16.1.6 to 16.5.1 while retaining the compatible `eslint-config-next` 16.1.6 rule set.
- Upgrade affected direct dependencies and converge vulnerable transitive packages on reviewed patched versions.
- Reduce the production dependency audit from 205 findings (7 critical, 83 high) to 5 moderate findings (0 critical, 0 high, 0 low).
- Move pnpm build-script decisions to the workspace `allowBuilds` policy.
- Exclude secrets, databases, uploads, generated media, caches, test output, and build artifacts from Git and Docker contexts.

### Changed

- Replace automatic Docker publishing with a manual build-only validation workflow.
- Add a sanitized `.env.example` and preserve upstream Apache-2.0 attribution in `NOTICE`.
