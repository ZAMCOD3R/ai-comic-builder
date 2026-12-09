# Phase 4E — Final Video Production, Assembly & Export

**Status:** Implemented and locally verified on Windows on 2026-12-07. No paid AI provider was called.

## Previous-phase verification

- Present: `AGENTS.md`, `docs/PHASE_4C_IMPLEMENTATION.md`, and `docs/FEATURE_PARITY_MATRIX.md`.
- Absent: `docs/PHASE_4D_IMPLEMENTATION.md`. Phase 4D therefore had no standalone implementation report to rely on.
- The existing episode/storyboard pages, version selector, version-scoped shot assets, and keyframe/reference controls were retained. Phase 4E repairs the preview/export gap without rebuilding those flows.
- Live AI video generation was not tested. All media used below was generated locally with FFmpeg by `scripts/phase4e-fixtures.mjs`.

## 1. Original FFmpeg architecture analysis

The browser called `POST /api/projects/[id]/generate` with `action: "video_assemble"`. That route used a private synchronous `handleVideoAssembleSync`, while background tasks used `src/lib/pipeline/video-assemble.ts`. Both eventually called `assembleVideo`, but they did not resolve episode/version/mode inputs or assembly options identically.

Original active flow:

```text
Episode Preview button
  -> generate route synchronous handler
  -> loosely selected shot videos
  -> assembleVideo
  -> episode/project finalVideoUrl update
  -> /api/uploads file response
  -> preview player/download
```

The worker registered during `src/instrumentation.ts` startup, but the preview UI bypassed it. Longer exports therefore held the browser request open even though an in-process task queue already existed.

## 2. Active export code path

Both synchronous compatibility callers and queued browser exports now use `src/lib/video/assembly-service.ts`:

```text
Episode Preview + versionId + selected mode
  -> POST generate (video_assemble, async: true)
  -> ownership and duplicate-task checks
  -> SQLite task queue / existing worker
  -> shared assembleSelectedVideo service
  -> exact episode + exact storyboard version
  -> exact active keyframe_video OR reference_video assets
  -> FFprobe validation
  -> per-clip normalization
  -> cut concat or xfade/acrossfade graph
  -> SRT from the rendered timeline
  -> optional subtitle burn
  -> source-audio + looping BGM amix
  -> unique MP4/SRT paths
  -> final FFprobe
  -> atomic DB pointer update after success
  -> preview through Range-capable /api/uploads
```

The old synchronous API contract remains available. `src/lib/pipeline/video-assemble.ts` delegates to the same service, so browser, worker, and compatibility callers no longer maintain separate selection logic.

## 3. Existing bugs and root causes

| Bug | Root cause |
|---|---|
| Wrong episode/version or mixed generation modes | Assembly inputs were resolved independently in two handlers and did not require a completed active asset for every selected shot. |
| Silent incomplete exports | Missing clips were filtered out rather than returned as a structured error. |
| Subtitle drift | SRT offsets indexed `shotSequence - 1` against metadata durations instead of the actual export timeline. |
| Source audio loss with BGM | The BGM stream replaced the assembled audio stream. |
| Hard-cut instability | Zero-duration `xfade` was treated like concat. |
| Mixed-source transition failure | Inputs were not fully normalized; portrait scaling produced non-square SAR (`405:406`) that later concat rejected against `1:1`. |
| Windows concat/path failures | Concat and subtitle filter paths were not consistently normalized/escaped. |
| Title card failure on this FFmpeg build | `fluent-ffmpeg` capability parsing reported lavfi unavailable even though FFmpeg 9.0.2 supported it. |
| Failed render could replace a good pointer | Output path/DB update sequencing was not isolated around a unique render. |
| Poor browser playback/seeking | `/api/uploads` loaded entire files and had no HEAD or byte-Range support. |
| Preview sent the wrong episode | The episode preview fetch/assemble path lost the route `episodeId` and did not consistently retain `versionId`. |

## 4. Modifications performed

- Added shared episode/version/mode-aware assembly service with an in-process render lock and structured `VideoAssemblyError` responses.
- Reworked the FFmpeg engine around real FFprobe durations and media properties.
- Normalized every source to the first clip's canvas, FPS, `yuv420p`, square SAR, H.264, AAC 48 kHz stereo; source files remain unchanged.
- Added proper concat-demuxer cuts and mixed concat/xfade/acrossfade filtergraphs. Transition duration is clamped and sub-100 ms overlaps become reported cuts.
- Added UTF-8 text-file-backed title/credits rendering, with no hardcoded branding.
- Added timeline-based SRT generation, optional burn-in, and preserved external SRT fallback.
- Mixed BGM with existing audio using `amix`; episode BGM overrides project BGM. Silent clips receive temporary synthetic audio for graph compatibility, removed when no real audio/BGM is required.
- Added async preview exports through the existing SQLite task queue, duplicate-submit protection, polling, response status checks, and retained synchronous compatibility.
- Added episode/project BGM upload/remove API with format, size, FFprobe, path, and ownership validation.
- Added HEAD/206/416 streaming behavior to `/api/uploads/[...path]`.
- Hardened ZIP paths and added episode/version-aware archive names plus final SRT files.
- Repaired the episode preview while preserving the original player, mode selector, previous/next controls, and thumbnail strip; added compact export options instead of an NLE editor.
- Added offline QA fixture generation in `scripts/phase4e-fixtures.mjs`.

## 5. Before/after behaviour

| Before | After |
|---|---|
| Browser used a blocking, divergent sync path. | Browser queues work; both paths use the same assembly service. |
| Missing shots could be silently omitted. | Export returns HTTP 422 `INCOMPLETE_SHOTS` with shot sequence and reason. |
| Mode assets could be selected loosely. | Keyframe and reference assets are selected independently and never mixed. |
| Metadata duration drove timing. | FFprobe duration drives transitions and subtitles. |
| BGM replaced clip audio. | Clip audio and BGM are mixed, with configurable BGM volume. |
| Previous final pointer was vulnerable during regeneration. | Unique render is probed first; DB pointer changes only after success. |
| Browser seeking/download lacked Range support. | HEAD, 206 partial content, and 416 invalid-range responses are implemented. |

## 6. Subtitle timing verification

The three QA shots deliberately use non-contiguous sequences `10`, `30`, and `50`. The keyframe export also inserted a one-second title and credits card and overlapped shots 10/30 by 0.5 seconds. Its generated SRT was:

```text
00:00:01,158 --> 00:00:02,029  Zara: Namaste, yeh hamari kahani hai.
00:00:02,083 --> 00:00:03,375  Zara: Ab rang aur raasta badal raha hai.
00:00:03,667 --> 00:00:04,687  Zara: Safar yahin khatam nahi hota!
```

The browser-generated reference export had no title card, so its downloaded SRT correctly shifted to `00:00:00,160`, `00:00:01,100`, and `00:00:02,667`. This proves timing follows the rendered clip timeline rather than raw shot numbers. Explicit ratios were respected; the dialogue without ratios received automatic per-shot timing. Subtitle burn-in returned `subtitleBurned: true`; the external SRT was also retained.

## 7. Audio mixing verification

- Episode BGM `880 Hz` overrode the empty project BGM.
- A `440 Hz` source-audio shot remained audible after BGM mixing.
- Band-pass/volume evidence on the 5.833333 s keyframe render:
  - 440 Hz source band: mean `-36.9 dB`, max `-27.0 dB`
  - 880 Hz BGM band: mean `-45.0 dB`, max `-39.7 dB`
  - 1200 Hz control band: mean `-69.0 dB`, max `-56.3 dB`
- Final audio was AAC, 48 kHz, stereo. The middle source clip intentionally had no audio and still normalized/assembled cleanly.

## 8. Transition testing results

| Case | Result |
|---|---|
| One clip | 200; 1.200000 s H.264/AAC MP4 |
| Three hard cuts | 200; 3.021354 s; concat demuxer path |
| dissolve | 200 |
| fade_in | 200 |
| fade_out | 200 |
| wipeleft | 200 |
| slideright | 200 |
| circleopen | 200 |
| 120 ms adjacent clip | 200; transition replaced with a cut and an explicit warning |
| Title/credits plus mixed cut/dissolve | 200; no index mismatch |

No zero-duration xfade is emitted. Cuts use concat; video fades use xfade; matching audio overlaps use acrossfade.

## 9. Final MP4 technical properties

Primary async keyframe evidence file:

`uploads/videos/phase4e-1796648618945-028340-project-phase4e-1796648618945-028340-episode-mixed-phase4e-1796648618945-028340-version-mix-final-np0CkrNUcuS2.mp4`

| Property | FFprobe result |
|---|---|
| Duration | 5.833333 s |
| Video | H.264, 640x360, 24 fps, yuv420p |
| Audio | AAC, 48 kHz, stereo |
| Contents | title, three mixed-dimension clips, dissolve/cuts, burned subtitles, source audio + BGM, credits |

Browser download evidence file: `%USERPROFILE%\Downloads\Phase 4E Offline QA-final.mp4` — H.264/AAC, 640x360, 30 fps, 3.866667 s, 1,310,829 bytes.

Additional aspect-ratio outputs were probed successfully: portrait `360x640 @ 24 fps` and square `480x480 @ 30 fps`.

## 10. Screenshot evidence

Antigravity browser QA captured a full-page screenshot of the episode preview at the exact version-scoped URL. The screenshot visibly showed:

- `3 / 3 shots completed`
- Keyframe and Reference mode buttons
- subtitle/title/credits/BGM export controls
- final player rendering the UTF-8 title `ZAM QA — Roman Hindi`
- successful final-video banner
- individual shot player, `1 / 3` navigation, and thumbnails `10`, `30`, `50`
- Download SRT, Download Video, and Assemble Final Video controls

After a real reference-mode browser export and full reload, the final player and both downloads remained visible. Browser console collection returned an empty warning/error array.

## 11. Download verification

- Browser MP4 download completed to `%USERPROFILE%\Downloads\Phase 4E Offline QA-final.mp4`; FFprobe validated it.
- Browser SRT download completed to `%USERPROFILE%\Downloads\Phase 4E Offline QA-subtitles.srt`; all three entries were present.
- Media endpoint: HEAD `200`, Range `bytes=0-99` returned `206` with exactly 100 bytes, invalid range returned `416` with `Content-Range: bytes */1295232`.
- Project ZIP returned `200 application/zip`, 1,570,026 bytes, 36 entries. It contained five episode final MP4s, the mixed episode SRT, and episode/version/shot-aware source paths.

## 12. Test matrix and remaining limitations

| Test | Result |
|---|---|
| A — one clip | Pass |
| B — three hard cuts | Pass |
| C — supported transitions | Pass; all six non-cut types exercised |
| D — dimensions/FPS mismatch | Pass; 640x360/24, 480x480/30, 360x640/25 normalized |
| E — missing middle shot | Pass; HTTP 422, sequence 2 reported |
| F — episode/version selection | Pass; invalid version HTTP 400 |
| G — keyframe/reference isolation | Pass; both generated separately |
| H — dialogue/SRT timing | Pass; non-contiguous sequences and title offset verified |
| I — source audio plus BGM | Pass; frequency-band evidence above |
| J — title/credits | Pass; English punctuation and Roman Hindi/Unicode rendered |
| K — failure preserves previous final | Pass; DB pointer byte-for-byte unchanged after 422 |
| L — refresh/playback/download | Pass in browser; MP4 and SRT downloaded and probed |
| M — invalid path/unauthorized | Pass; invalid source rejected 422, wrong user 404 |

Other reliability evidence: async task `EiaQ7twq1w0I` completed; an immediate duplicate export returned `409 EXPORT_ALREADY_RUNNING`; temporary render directories were collision-resistant and cleaned after each run.

Remaining limitations:

- Live provider video generation was not tested and is not claimed as verified.
- The task worker is process-local/SQLite-backed. A server restart interrupts a running FFmpeg child; no unrelated queue platform was introduced.
- Existing FFmpeg output profile is H.264/AAC and source-sized; no 4K profile is promised.
- Full repository lint still has 5 pre-existing errors and 71 warnings outside the Phase 4E changes. The Phase 4E targeted lint has 0 errors and 18 warnings.
- `pnpm build` compiles, typechecks, and generates all static pages, then Windows blocks a pnpm standalone symlink with `EPERM`. Repair: enable Windows Developer Mode or run the build terminal as Administrator, remove the generated `.next` cache, then rerun `pnpm build`. No system setting was changed automatically.

## 13. Readiness for Phase 5

Phase 4E's local functional success criteria are met: an existing episode/version can be opened, a mode selected, completed clips previewed, a queued final assembled with transitions/subtitles/BGM, refreshed, played, and downloaded as a probed MP4 without mutating source assets. Failed exports do not replace a previous successful pointer.

Phase 5 was not started. Before production deployment, resolve the Windows standalone symlink permission and the repository-wide pre-existing lint debt; live paid-provider verification remains a separate explicitly authorized activity.

## Verification commands

- `pnpm exec tsc --noEmit` — pass, 0 errors.
- Targeted ESLint over all Phase 4E files — pass, 0 errors / 18 warnings.
- `pnpm lint` — 5 pre-existing errors / 71 warnings.
- `pnpm build` — compile/typecheck/static generation pass; final standalone symlink `EPERM` as documented above.
- FFmpeg/FFprobe `9.0.2-full_build`; libx264, AAC, concat demuxer, xfade, drawtext, subtitles/libass, amix, and acrossfade detected.

