# Character & World Consistency System

## 1. Structured Character Intelligence

- `src/lib/theory/character-intelligence.ts` extracts named characters from the approved Story Foundation with structured `character_bible_json` (appearance, silhouette, outfit/costume palette, facial markers, props, personality traits) and `character_relations`.
- `src/components/theory/character-studio.tsx` provides 4-view turnaround generation (`character_assets`), manual reference image upload, active version switching, and approval state (`approved_status`) synchronized with downstream storybook planning.

## 2. World Bibles (`world_bibles` Table & `src/lib/storybook/world-builder.ts`)

Each distinct universe or location receives a persistent World Bible record containing:
- `universeName`
- `architecturalStyle`
- `landscape`
- `atmosphere`
- `lighting` and `timeOfDay`
- `dominantColors`
- `techOrMagic`
- `hazards` and `visualMotifs`

## 3. Artwork Prompt Conditioning (`src/lib/storybook/artwork.ts`)

When generating artwork for a storybook cover, standalone block, or individual panel inside `panel_sequence_2` / `panel_sequence_3`:
1. The system resolves every matching character's active `character_assets` reference image (front portrait / approved sheet) and injects those file paths as `referenceImages` + `referenceLabels`.
2. Visual traits from `character_bible_json` plus matching `world_bibles` lighting/architecture/palette are merged into the image prompt.
3. All prompts strictly separate pure visual imagery from typography (`Pure artwork ONLY. Never render speech bubbles, captions, watermarks, or embedded text`), keeping lettering in `caption` and `dialogueJson` HTML layers.
4. Every newly uploaded or generated artwork appends a versioned entry to `versions_json` so prior versions can be restored from the StoryBook Studio UI in one click.
