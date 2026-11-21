# Design

The world is a **ledger of iron**. The app mark is a tally: four strokes and a
fifth that crosses them, the way a set is counted on a wall. Everything else
follows from that gesture. The app is a counting surface in a room with weights
in it, read at arm's length with chalk on the hands, not a card feed.

Mode: **Operate**. The screen serves the task. Expression lives in precision, in
the numerals and in one accent used as a stroke.

## What this world refuses

These are the habits the first pass fell into, listed so they do not come back.

- Pill-shaped everything. The corner is 6 for a control, 10 for a card, 14 at
  the most. Nothing in the app is a blob.
- Hairlines as texture. A rule appears only between rows inside one group. Two
  groups are separated by space.
- A screen made of label-and-value text rows with nothing drawn on it.
- The accent on more than one thing per screen. Ember fills the primary action,
  or marks the day, never both at once in the same block.
- Accent on small text. In the light theme orange text fails contrast, so ember
  is a fill, a 1.5 px edge or a stroke, never a caption.
- A border under a shadow. One elevation cue per surface, and it is the border.
- Nested cards.

## Color

Tokens live in `src/theme/tokens.ts` and are mirrored into `src/global.css`;
`src/theme/tokens.test.ts` fails if the two drift.

| Role | Light | Dark |
| --- | --- | --- |
| background | Paper `#F4F2EC` | Iron `#101113` |
| surface | `#FFFFFF` | `#191B1E` |
| surfaceMuted | `#EAE7DF` | `#22252A` |
| border | `#D9D6CC` | `#34373C` |
| text | Iron `#101113` | Chalk `#F3F1EA` |
| textMuted | `#5D5F63` | `#9A9CA1` |
| accent | Ember `#FF4F1F` | Ember `#FF4F1F` |
| onAccent | Iron `#101113` | Iron `#101113` |

Ember is the only accent. Both themes get the same care and both reach AA.

## Type

Space Grotesk, one family, embedded in the binary by the `expo-font` plugin so
the first frame is never a fallback face.

| Role | Size | Weight | Notes |
| --- | --- | --- | --- |
| Screen title | 32 / 36 | bold | tracking -0.8 |
| Welcome title | 40 / 42 | bold | tracking -1.2, the one display moment |
| Card headline | 24 | bold | |
| Body | 16 / 24 | regular | |
| Lead | 17 | regular | subtitles and explanations |
| Label | 12 | medium | upper case, tracking 1.2, the ledger voice |
| Numeral | any | bold | `fontVariant: ['tabular-nums']`, always |

Every number the eye reads down a column is tabular. The timer in stage 2 is the
extreme case of the same rule.

## Shape and space

- Radius: `sm` 6 for controls and rows, `md` 10 for cards and the primary
  action, `lg` 14 at the most, `full` only for a chip.
- Touch target 56 dp for anything pressed during a workout, 48 dp minimum
  elsewhere, 8 dp between targets.
- Screen gutter 20. Gap between blocks 24. Card padding 20.
- The footer that holds the primary action is held by space, not by a rule.

## Signature elements

- **The week strip** (`src/components/ui/week-strip.tsx`). Seven days drawn as
  tally strokes: a filled stroke for a day earned, an ember stroke for today, an
  outline for what is planned, a dashed stroke for a day missed, a dot for rest.
  It is the mark's own gesture doing a job.
- **The step bars** (`src/components/ui/steps.tsx`). The same strokes, counting
  the first-run flow.
- **The icon block** (`src/components/ui/icon-badge.tsx`). A drawn icon on a
  square. It replaces illustration, which this world does not have.

## Icons

`@expo/vector-icons/MaterialCommunityIcons`, one family across the app, one
weight. No emoji, ever, and no unicode glyph standing in for an icon.

## Motion

Only to explain a change of state, 150 to 250 ms, and reduced motion is honored.
The splash hands over to the app by drawing the mark bar by bar; nothing else in
the app has an entrance.

## Components from Reacticx

Copied into `src/components/ui/reacticx` and adapted to these tokens. The code is
ours now. Only a component that does a job enters; decoration does not.

| Component | Why it is here |
| --- | --- |
| `list` | Grouped rows with icon, value and chevron. It is what replaced the wall of hairlines on Perfil. Adapted: 56 dp rows, radius 10, our palette, Space Grotesk, tabular values, and the iOS shadow removed. |
| `progress` | The phase's week progress. |
| `circular-progress` | The rest ring in stage 2. |
| `segmented-control` | The settings picker in stage 5. |
| `check-box` | The warmup checklist in stage 2. |
| `Shimmer` | Skeletons while data loads, instead of a spinner. |
| `Toast` | Transient feedback that does not interrupt. |
| `rolling-counter` | Counts that change during a session. |
| `icon-tile`, `squircle-view` | Pulled in as dependencies of the above. |

ESLint keeps its full rule set on everything this project writes; the registry
folder turns off the rules that fight Reanimated's shared-value idiom, and
`eslint.config.js` says why.

## States

Every screen draws loading, empty, error and offline. An empty state teaches what
the screen will hold rather than saying there is nothing here.
