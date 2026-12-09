# Final Performance Report — 2026-12-08

## Measured results

| Check | Actual result |
|---|---|
| Production compile | PASS, final compile in 61s |
| Static generation | PASS, 14/14 pages in 592ms |
| Warm `/api/ai/status` in dev | 31–75ms after compilation |
| Warm Character sheets API | 54ms after compilation |
| Demo login API | 19ms after compilation |
| Demo logout API | 9ms after compilation |
| Unauthorized project API after logout | 401 in 6ms |

Cold Turbopack compilation took tens of seconds on this Windows workstation and is not a production request-time measurement. No Lighthouse score was recorded, so none is claimed.

## Optimizations in scope

- Dashboard provider status loads independently behind skeletons.
- Character thumbnails and sheet images use lazy loading and explicit intrinsic dimensions.
- Navigation uses client transitions and persistent collapse state.
- Quality mode is persisted and controls managed text-model routing.
- Existing AI response deduplication/cache remains in `src/lib/ai/cache.ts`.

## Remaining work

- Replace or formally exempt legacy raw `<img>` usage screen-by-screen.
- Add bundle analysis and Lighthouse CI under a stable production server.
- Add visual regression snapshots for 390/768/1024/1440 widths.
