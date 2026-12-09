# Bento Design System

## Foundation

Canonical tokens live in `src/app/globals.css`; product intent lives in `DESIGN.md`.

| Token | Value | Use |
|---|---|---|
| Background | `#F7F8FA` | Application canvas |
| Surface | `#FFFFFF` | Cards, headers, editors |
| Primary text | `#171717` | Headings and body |
| Secondary text | `#667085` | Supporting copy |
| Border | `#E8EAED` | Card and input separation |
| Coral | `#E8553A` | Primary/active actions |
| Emerald | `#10B981` | Approved/ready/success |

## Primitives

- `.bento-card`: white, 1px subtle border, 20px radius, low shadow.
- `.bento-card-interactive`: one-pixel lift and shadow increase on hover.
- `.select-apple`: 38px accessible select with coral focus treatment.
- `.animate-page-in`, `.animate-fade-up`: restrained entrance motion; all animation collapses under reduced-motion preferences.

## Composition

- Prefer asymmetric card spans only when they express priority.
- Keep one dominant action per card.
- Use real counts and persisted status only; never invent dashboard metrics.
- Responsive grid changes content order by importance, not decorative symmetry.
- Use coral sparingly; neutral surfaces should carry most of the interface.
