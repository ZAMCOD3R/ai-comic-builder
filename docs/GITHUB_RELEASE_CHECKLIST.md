# GitHub Release Checklist — 2026-12-08

## Verified locally

- [x] `.gitignore` excludes `.env*` except `.env.example`, `data*/`, `uploads/`, build output, and dependencies.
- [x] `.env.example` contains placeholders only and defaults demo auth off.
- [x] Credential-shaped literal scan found no matches outside ignored secret/data paths.
- [x] TypeScript, ESLint (zero errors), and production build pass.
- [x] README documents pnpm setup, supported languages, providers, and local demo mode.
- [x] No paid AI provider call was made during release verification.

## Blocked outside repository content

- [ ] Initialize or restore the intended Git repository metadata (`.git` is absent in this workspace).
- [ ] Confirm the canonical GitHub remote and branch protection.
- [ ] Review the complete diff from a known baseline.
- [ ] Commit with an approved release message and push without force.
- [ ] Tag only after CI and deployment smoke tests pass.

No commit, tag, remote change, or push was attempted because this directory is not currently a Git worktree.
