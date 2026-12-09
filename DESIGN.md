# ZAM Studio Design Direction

## Product mode

Operate: a calm, production-focused creative workspace. The interface should help creators move from idea to approved comic/storybook output without dashboard theatre or decorative controls.

## Visual language

- Canvas: `#F7F8FA`; surfaces: `#FFFFFF`; border: `#E8EAED`.
- Primary text: `#171717`; secondary: `#667085`; muted: `#98A2B3`.
- Coral `#E8553A` is reserved for primary actions and active navigation.
- Emerald `#10B981` communicates approved/ready/success state.
- Cards use 16–20px radii, subtle borders, and restrained shadow. Avoid glass effects and gradients as decoration.
- Display headings use the established editorial serif stack; controls and body copy use the system sans stack.

## Layout rules

- Dashboard: responsive bento composition with a primary creation surface, resume card, provider status, credit mode, quick actions, and the real project library.
- Project studio: 56px sticky top bar; 240px expanded / 72px collapsed workflow navigation.
- Character workspace at desktop: 280–300px character list plus a `minmax(0, 1fr)` editor. Below desktop, list and editor stack.
- Mobile: one content column, 16px gutters, and five bottom workflow tabs.

## Interaction rules

- Motion is 160–240ms and honors `prefers-reduced-motion`.
- Every visible control performs a real action. Disabled controls explain prerequisites through surrounding copy or a title.
- Destructive operations keep an explicit confirmation.
- Character edits show dirty state, warn before navigation/unload, and only enable Save when content changed.

## Accessibility floor

- Semantic links/buttons, visible focus rings, labelled form controls, meaningful image alt text, and keyboard-operable navigation.
- Status is communicated with text as well as color.
- Responsive layouts must remain usable at 390, 768, 1024, 1280, 1440, and 1920 CSS pixels.
