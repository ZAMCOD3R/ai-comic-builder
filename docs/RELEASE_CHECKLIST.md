# Release Readiness Checklist — ZAM AI Comic Builder

**Release Candidate:** Phase 5 Stabilized Baseline  
**Date:** 2026-12-07

---

## Release Decision

| Target Environment | Verdict | Rationale |
|---|---|---|
| **Local / Self-Hosted Single-Creator / Trusted LAN** | **GO (Ready)** | All build, lint, DB index, FFmpeg export, mocked AI pipeline, and browser persistence checks pass cleanly. |
| **Public Internet / Multi-Tenant SaaS** | **NO-GO (Blocked)** | Blocked on (1) `next@16.1.6` & critical dependency advisories (`pnpm audit`) and (2) client-asserted `x-user-id` identity model requiring server-side auth. |

---

## Mandatory Gate Verification

- [x] **TypeScript (`pnpm exec tsc --noEmit`):** Exit `0` after final code edit.
- [x] **ESLint (`pnpm lint`):** Exit `0` (`0` errors, `71` warnings).
- [x] **Production Build (`DISABLE_STANDALONE=1 pnpm build`):** Exit `0`, all 11 static/dynamic pages & API routes built cleanly.
- [x] **Production Runtime & Task Worker (`DISABLE_STANDALONE=1 pnpm start`):** Boots cleanly in `2s`, runs Drizzle migrations + `ensurePerformanceIndexes` + `TaskWorker`.
- [x] **Automated QA Suite (`phase5_qa_suite.mjs`):** `11/11` tests pass across Unit, DB Indexes/Benchmark (`2.59x`), Security (`401`/`404`/SSRF/Key Redaction/Traversal), Mocked Pipeline + FFprobe (`3.02s`, `h264/aac`) + `206` Range + ZIP + Cascading `DELETE` + Locale HTML.
- [x] **Live Browser UI QA (`http://localhost:3000/en`):** `0` console errors, `0` hydration warnings, Project → Episode → Script Save/Reload/Delete verified; existing user project `Spidey` preserved untouched.
- [x] **Clean Test Artifacts:** Ephemeral Phase 5 projects/agents deleted automatically; aborted `E66V4Ntivnjt` test row removed cleanly.
- [ ] **Real Paid AI Provider Smoke Check (Manual Operator Step):** Trigger 1 text, 1 image, and 1 video generation with real user-owned credentials before creator handover.
- [ ] **Dependency Security Upgrade (`next >= 16.4.1`) & Server-Side Auth:** Required **before** any public Internet/multi-tenant deployment (requires explicit owner approval).

---

## Post-Release Rollback Plan
1. Keep a pre-deployment backup copy of `data/aicomic.db` and `uploads/`.
2. Because all Phase 5 database additions use idempotent `CREATE INDEX IF NOT EXISTS` (`idx_*`) and zero destructive schema drops, application code changes can be reverted directly while preserving existing user projects (`Spidey`, `sdc`).
3. If an individual index or code patch causes regressions, stop `next start`, restore the prior source checkout + `pnpm install --frozen-lockfile`, rebuild, and restart cleanly against the backed-up `data/` and `uploads/`.
