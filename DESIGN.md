# Design

The world is a **ledger of iron**. The app mark is a tally: four strokes and a
fifth that crosses them, the way a set is counted on a wall. Everything else
follows from that gesture. The app is a counting surface in a room with weights
in it, read at arm's length with chalk on the hands, not a card feed.

Mode: **Operate**. The screen serves the task. Expression lives in precision, in
the numerals and in one accent used as a stroke.

## What this world refuses

These are the habits the first pass fell into, listed so they do not come back.

- **The small upper-case letter-spaced label.** It is the clearest single tell of
  a generated interface. Groups and fields are named in sentence case at 14.
- Pill-shaped everything. The corner is 6 for a control, 12 for a card, 16 at the
  most. Nothing in the app is a blob.
- **Hairlines as texture, and borders as elevation.** A surface is separated from
  the ground by a step in tone. The only rules left are the ones inside a grouped
  table, which is a table and keeps a table's conventions.
- A screen made of label-and-value text rows with nothing drawn on it. A workout
  shows the still of each movement.
- **Ember under a letter.** Open ember with near-black on it reads as a hazard
  sign. The signal never carries text; the closed-down fill does.
- A row of identical abstract marks standing in for information. The week is
  dates, the way a calendar is read.
- A border under a shadow, and shadows on things at rest.
- **A coloured edge across the top of a card.** A four-pixel ember stripe is a
  border doing a signal's job, and it put three oranges on one card: the stripe,
  the letter block and the word. The day's block is the ink field; that is the
  whole mark.
- **The round filled tile behind a row's icon.** It made every settings row 72 dp
  tall and said nothing the label did not. A drawn glyph in the icon slot, at the
  muted tone.
- **An empty state built from a tile, a heading and a row of icon bullets.** It is
  ornament standing where the content will be. Say what the screen will hold.
- **A greeting.** This is a tool with one user, who knows his own name.
- The same thing said twice on one screen at two sizes.
- The project's own plan in the interface. No stage numbers, no roadmap.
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
| accentFill | Ember Deep `#D93B12` | Ember Deep `#D93B12` |
| onAccent | `#FFF6F2` | `#FFF6F2` |
| ink | Iron `#101113` | `#202329` |
| inkMuted | `#24272C` | `#2A2E35` |
| onInk | Chalk `#F3F1EA` | Chalk `#F3F1EA` |
| onInkMuted | `#9A9CA1` | `#9A9CA1` |

Ember is the only accent and it has two jobs that never swap.

- **`accent` is the signal.** Today's date cell, the edge of the day that asks
  something, a progress fill, the focused field's ring. It is always a shape and
  there is never a letter on top of it.
- **`accentFill` is the paint of the primary action.** The same hue closed down
  until near-white on it reaches 4.4:1, which open ember never does without
  resorting to near-black, and ember under near-black is a hazard sign.

A disabled action is not a faded accent: it is `surfaceMuted` with muted text.

**Ember never touches grey.** It is painted on a field, the ink block or the page
ground, and what sits on it is near-white. An ember tile with a near-black glyph
is a hazard sign, and an ember glyph on a grey tile goes muddy. Both are out.

**The ink field is how the light theme gets weight.** The one block that carries
a screen is painted in `ink`, so in the light theme the page has a dark thing on
it rather than one more white rectangle, and the accent has somewhere to live
that is not grey. In the dark theme `ink` sits a step above `surface`, so the
same block still lifts off the ground.

## Type

**Archivo**, one family, four weights, embedded in the binary by the `expo-font`
plugin so the first frame is never a fallback face.

It is a grotesque drawn for signage and for small text, which is exactly the two
jobs this app has: a count read from the floor at a metre and a half, and a table
of settings read in the hand. Its figures are lining, tabular and open. The face
it replaced was a display grotesque that turned the 1 and the G into ornament at
every size, and read as a designer's pick rather than a tool's.

Five steps, far enough apart that the eye never has to measure: **56, 28, 19, 16,
13**. The scale lives in `typeScale` and nothing in the app sets a size outside
it. The components are in `src/components/ui/typography.tsx`.

| Role | Size / line | Weight | Notes |
| --- | --- | --- | --- |
| Display | 56 / 58 | bold | tracking -2.2, tabular. One per screen, always a count |
| Screen title | 28 / 32 | bold | tracking -0.8 |
| Headline | 19 / 25 | semibold | tracking -0.3. Bold at this size shouts |
| Body | 16 / 23 | regular | tracking -0.1 |
| Caption | 13 / 18 | regular | |
| Label | 13 / 18 | medium | sentence case, names a group or a field |

A literal size in a `className` is a defect. The one earlier pass left nine sizes
scattered across the app, which is how a scale stops being one.

Every number the eye reads down a column or watches change is tabular. The rest
clock is the extreme case of the same rule.

## Shape and space

- Radius: `sm` 6 for controls and rows, `md` 10 for cards and the primary
  action, `lg` 14 at the most, `full` only for a chip.
- Touch target 56 dp for anything pressed during a workout, 48 dp minimum
  elsewhere, 8 dp between targets.
- Screen gutter 20. Gap between blocks 24. Card padding 20.
- The footer that holds the primary action is held by space, not by a rule.

## Signature elements

- **The week** (`src/components/ui/day-strip.tsx`). Seven dates, the way a gym
  app is read: the day of the month in a cell whose fill says what the day is.
  Ink for a day trained, ember for today, surface for what is still ahead, bare
  for rest. How full the cell is carries the state, so none of it rests on
  colour. Above it, the week's count in the display step: **0 / 5**.
- **The still of the movement** (`src/components/ui/exercise-thumb.tsx`). Every
  exercise on the day's card carries its photograph from the private bucket,
  signed in one batch. Three of the catalogue's exercises have no match in the
  open set and show a drawn mark, never a broken frame.
- **The letter of the workout** (`src/components/ui/workout-badge.tsx`). A, B or
  C in a filled block, ember on the ink field and ink on the page ground. It is
  the workout's identity everywhere it appears.
- **The step bars** (`src/components/ui/steps.tsx`). Strokes counting the
  first-run flow.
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
| `list` | Grouped rows with icon, value and chevron. It is the whole of Perfil: about you, alarm, appearance, account. Adapted: 56 dp rows, radius 10, our palette and scale, tabular values, the iOS shadow removed, and the hairline around the card removed in favour of the tone step the rest of the app uses. |
| `progress` | The phase's week progress. |
| `circular-progress` | The rest ring in stage 2. |
| `segmented-control` | The settings picker in stage 5. |
| `check-box` | The warmup checklist in stage 2. |
| `Shimmer` | Skeletons while data loads, instead of a spinner. |
| `Toast` | Transient feedback that does not interrupt. |
| `rolling-counter` | Counts that change during a session. |
| `icon-tile`, `squircle-view` | Pulled in as dependencies of the above. |

`docs/reacticx-catalogo.md` maps the whole registry, all 165 of them, with what
each one is and whether it has a job here. It is read before any new component is
written.

ESLint keeps its full rule set on everything this project writes; the registry
folder turns off the rules that fight Reanimated's shared-value idiom, and
`eslint.config.js` says why.

## States

Every screen draws loading, empty, error and offline. An empty state teaches what
the screen will hold rather than saying there is nothing here.
