# GitHub Security Release Notes

**Audit date:** 2026-12-09  
**Package manager:** pnpm 12.26.0  
**Runtime used for verification:** Node.js 24.22.1 on Windows

## Dependency changes

| Package | Before | After |
| --- | --- | --- |
| `next` | 16.1.6 | 16.5.1 |
| `eslint-config-next` | 16.1.6 | 16.1.6 (compatibility pin) |
| `@google/genai` | 1.44.0 | 1.52.0 |
| `drizzle-orm` | 0.45.1 | 0.45.4 |
| `shadcn` | 4.0.2 | 4.24.1 |
| `@ai-sdk/google` | 3.0.43 | 3.0.152 |
| `@ai-sdk/openai` | 3.0.41 | 3.0.147 |
| `ai` | 6.0.116 | 6.0.343 |
| `mammoth` | 1.12.0 | 1.13.1 |
| `nanoid` | 5.1.7 | 5.1.16 |
| `next-intl` | 4.8.3 | 4.16.4 |
| `openai` | 6.27.0 | 6.49.0 |
| `@tailwindcss/postcss` | 4.2.1 | 4.3.5 |

Reviewed pnpm overrides pin patched versions of `@babel/core`, `@xmldom/xmldom`, `brace-expansion`, `cross-spawn`, `flatted`, `js-yaml`, `lodash`, `picomatch`, `protobufjs`, `source-map-js`, `ws`, and `zod`. `eslint-plugin-react-hooks` remains on the previously verified 7.0.1 rule set so the security upgrade does not turn existing application patterns into release-blocking lint errors. Overrides remain exact and are covered by install, test, lint, typecheck, build, and browser checks.

## Audit result

| Audit | Critical | High | Moderate | Low |
| --- | ---: | ---: | ---: | ---: |
| Before | 7 | 83 | 101 | 14 |
| After | 0 | 0 | 5 | 0 |

`pnpm audit --prod --audit-level=high` is the publication gate and passes when no high or critical production advisory remains.

## Remaining findings

- Five moderate transitive findings remain in `baseline-browser-mapping`, `glob`, and `minimatch` paths.
- The `glob`/`minimatch` remediations reported by the registry require incompatible major-version forcing beneath Archiver and Google authentication tooling. They are not forced in this release because that could silently break ZIP export or authentication support.
- These findings remain visible in the full audit and must be revisited when compatible parent releases are available.

## Credential and artifact controls

- Staged source and the seed Git history were scanned for common API-key, token, password, private-key, and embedded-auth URL patterns.
- Real `.env` files, SQLite databases, uploads, generated media, caches, and build output are ignored.
- Docker build context exclusions mirror the Git safety boundary.
- Provider status UI displays masked suffixes; no live inference was performed during hardening.
