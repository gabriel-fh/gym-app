# Product

<!-- impeccable:product-schema 1 -->

Every fact here comes from the project brief the user wrote, not from an interview.
The brief is the requirements document for this project and answers what init would
otherwise ask.

## Platform

android

## Users

One person: Gabriel, the owner of the app. He trains calisthenics at home, five days
a week, with a pull-up bar, a chair, a step, a backpack with books and a hand grip.
During a workout the phone is on the floor or on a chair, a metre or more away, and
his hands are chalked, sweaty or still on the bar. He is a React Native developer, so
he reads the app as a practitioner of the craft as well as its user.

The app is never published to a store. It is installed by APK and updated over the
air. There is no second user, no sharing, no social layer.

## Product Purpose

Guide the day's workout set by set, time the rest with an alarm that fires with the
screen locked, and keep the whole history so progress is visible and a coach can
judge the next phase. Success is simple: he trains with the app in hand instead of a
note app, and never misses a rest because the phone went quiet.

## Positioning

A training log usually records what happened. This one runs the session while it
happens: it owns the rest clock, speaks during the set, and treats each program as a
phase with a start, an end and a verdict. The AI is a coach that reads his real log,
not a chat bolted onto a tracker.

## Operating Context

- A workout is a phase: a program with a validity window, weeks, a weekly schedule
  and an assessment at each end. Phase 1 runs 23/11/2026 to 18/12/2026.
- Three workouts, A, B and C, on a five-day week, with active recovery on Saturday
  and full rest on Sunday.
- The training day is a local date on the device, never derived from UTC. A session
  belongs to the day it started, even past midnight.
- The app has to work with no network: every write goes to local storage and a sync
  queue first.
- Rest between sets runs from 60 to 150 seconds. The alarm has to cut through a room
  with the screen locked.
- Pain notes are health data. They stay in his own database, out of logs and out of
  any error tool.

## Capabilities and Constraints

- Expo SDK 58, React Native, TypeScript strict, Expo Router, NativeWind. Android
  only; iOS is out of scope.
- Supabase for auth, Postgres with row level security, Edge Functions and Realtime.
- Local storage is MMKV, with the session in an encrypted instance.
- Code, names and comments in English. Every string the interface shows is pt-BR and
  comes from `src/strings`.
- No emoji anywhere: interface, notifications, commits, code or docs.
- Component source copied in from Reacticx rather than pulled from npm, for anything
  that earns its place.
- The AI coach and the phase review arrive in a later stage; their screens exist but
  are empty today.

## Brand Commitments

- Name: Gym App. A development variant installs beside it as Gym App Dev.
- The mark is four tally bars crossed by a fifth stroke: a set counted on a wall. It
  is the single source of every icon and splash, at `assets/brand/mark.svg`.
- Colors: Iron `#101113`, Chalk `#F3F1EA`, Ember `#FF4F1F`, Paper `#F4F2EC`. Ember is
  the only accent, and in the light theme it never carries small text.
- Typeface: Space Grotesk, embedded in the binary, with tabular numerals.
- Voice: short, direct, pt-BR, no marketing copy inside the app, no cheerleading.

## Evidence on Hand

- `supabase/seed/phase-1.json`: the real Phase 1, the workout he actually starts on
  23/11/2026, including every exercise, cue and prescription.
- `supabase/migrations`: the real data model, 25 tables.
- 18 exercise stills in the private `exercise-media` bucket; three exercises have no
  image and must show a placeholder, never a broken frame.
- There are no other users, no reviews, no metrics and no customers. Nothing of the
  kind may be invented in the interface.

## Product Principles

1. It is a training tool, not a social network. Nothing on screen exists to be shared
   or admired.
2. Readable at a metre and a half. The timer and the counts are enormous and tabular.
3. One primary action per screen during a session, within reach of the thumb, with a
   touch target of 56 dp or more. Zero typing while training.
4. Every state is designed: loading, empty, error, offline, success. The day screen
   is never blank.
5. Motion only when it explains a change of state, and reduced motion is honored.

## Accessibility & Inclusion

Light and dark get the same care, both at AA contrast. The app has to stay usable
with the system font at its largest setting and with TalkBack. Selection and status
are never signalled by color alone.
