import { randomUUID } from 'expo-crypto';
import { create } from 'zustand';

import {
  cancelAlarm,
  scheduleAlarm,
  REST_CATEGORY_ID,
  type RestSound,
} from '@/lib/notifications';
import { appStorage, readJson, writeJson } from '@/lib/storage';
import { enqueue } from '@/lib/sync-queue';
import { strings } from '@/strings';

import {
  beginRest,
  closesTheSet,
  currentExercise,
  editSet,
  endRest,
  focusExercise,
  logSet,
  markExerciseDone,
  markWarmupDone,
  nextSet,
  nudgeRest,
  stretchRest,
  resumeExercise,
  setImage,
  skipExercise,
  undoLastSet,
  writeNote,
  type LogInput,
} from './actions';
import { sessionDraftSchema, type SessionDraft } from './model';
import { queueAll, type CheckIn, type FinishStatus } from './persist';
import { isClockImplausible, read as readRest } from './rest-timer';

const DRAFT_KEY = 'session.draft';

/**
 * The workout in progress. It lives in MMKV before it lives anywhere else, so the app
 * being killed mid-set loses nothing, and every change is queued for the server on the
 * spot rather than at the end: a session that never gets finished is still a session
 * that happened.
 */

function read(): SessionDraft | null {
  const draft = readJson(appStorage, DRAFT_KEY, sessionDraftSchema);

  if (!draft) {
    return null;
  }

  // A clock that jumped backwards would otherwise leave a rest that never ends. A rest
  // whose end has passed is simply over: the alarm has already rung for it.
  const now = Date.now();

  if (isClockImplausible(draft.rest, now) || readRest(draft.rest, now).done) {
    return { ...draft, rest: { status: 'idle' } };
  }

  return draft;
}

function write(draft: SessionDraft | null): void {
  if (draft) {
    writeJson(appStorage, DRAFT_KEY, draft);
  } else {
    appStorage.remove(DRAFT_KEY);
  }
}

type State = {
  draft: SessionDraft | null;
  /** The sound the rest alarm uses, handed in from settings when the session starts. */
  sound: RestSound;
};

type Actions = {
  start: (draft: SessionDraft, sound?: RestSound) => void;
  finishWarmup: () => void;
  /** Logs a set and, when the set closes, starts the rest the phase asked for. */
  completeSet: (input: Omit<LogInput, 'setId' | 'completedAt'>) => Promise<void>;
  undo: () => Promise<void>;
  edit: (exerciseId: string, setId: string, change: Parameters<typeof editSet>[3]) => void;
  skip: (exerciseId: string, reason: string | null) => Promise<void>;
  markDone: (exerciseId: string) => Promise<void>;
  /** Starts the rest that belongs to one exercise, without logging anything. */
  restFor: (exerciseId: string) => Promise<void>;
  resume: (exerciseId: string) => void;
  /** Saves what I wrote about a movement, against the movement itself. */
  saveNote: (exerciseId: string, note: string) => void;
  /** The picture of a movement, replaced while the workout is open. */
  changeImage: (exerciseId: string, imageUrl: string | null) => void;
  focus: (exerciseId: string) => void;
  nudge: (deltaSeconds: number) => Promise<void>;
  /**
   * Buys more rest from now, which is what the alarm's own button does. The rest it
   * belonged to has usually just ended, so this starts a new one when none is running.
   */
  extend: (seconds: number, exerciseId: string | null) => Promise<void>;
  /** The rest reached its end. It does not keep counting: it is over. */
  elapse: () => void;
  stopRest: () => Promise<void>;
  finish: (status: FinishStatus, checkIn: CheckIn) => Promise<void>;
  discard: () => Promise<void>;
};

async function clearAlarm(draft: SessionDraft | null): Promise<void> {
  if (draft?.rest.status === 'running' && draft.rest.notificationId) {
    await cancelAlarm(draft.rest.notificationId);
  }
}

/**
 * The alarm carries what comes next, so the lock screen is enough to act on, and the
 * id of the exercise it belongs to, so tapping it lands on that exercise rather than
 * on whatever screen the app was left on.
 */
async function scheduleRest(
  draft: SessionDraft,
  seconds: number,
  sound: RestSound,
): Promise<string> {
  const upcoming = currentExercise(draft);

  return scheduleAlarm({
    at: new Date(Date.now() + seconds * 1000),
    title: strings.notifications.restDoneTitle,
    body: upcoming
      ? `${upcoming.name}, série ${nextSet(upcoming).setNumber}`
      : strings.session.restOverLast,
    sound,
    category: REST_CATEGORY_ID,
    data: upcoming ? { exerciseId: upcoming.id } : {},
  });
}

/** Drops the alarm the rest had and books the one its new end needs. */
async function reschedule(
  previous: SessionDraft,
  moved: SessionDraft,
  sound: RestSound,
): Promise<SessionDraft> {
  await clearAlarm(previous);

  if (moved.rest.status !== 'running') {
    return moved;
  }

  const seconds = Math.round((moved.rest.endsAt - Date.now()) / 1000);
  const notificationId = seconds > 0 ? await scheduleRest(moved, seconds, sound) : null;

  return { ...moved, rest: { ...moved.rest, notificationId } };
}

export const useSessionStore = create<State & Actions>((set, get) => ({
  draft: read(),
  sound: 'twoBeeps',

  start: (draft, sound = 'twoBeeps') => {
    write(draft);
    queueAll(draft);
    set({ draft, sound });
  },

  finishWarmup: () => {
    const draft = get().draft;
    if (!draft) return;

    const next = markWarmupDone(draft);
    write(next);
    set({ draft: next });
  },

  completeSet: async (input) => {
    const { draft, sound } = get();
    if (!draft) return;

    const exercise = draft.exercises.find((entry) => entry.id === input.exerciseId);
    if (!exercise) return;

    const willClose = closesTheSet(exercise);
    const logged = logSet(draft, {
      ...input,
      setId: randomUUID(),
      completedAt: new Date().toISOString(),
    });

    // A per-side set rests only once both sides are in.
    if (!willClose) {
      write(logged);
      queueAll(logged);
      set({ draft: logged });
      return;
    }

    await clearAlarm(draft);

    const seconds = exercise.target.restSeconds ?? 0;
    let notificationId: string | null = null;

    if (seconds > 0) {
      notificationId = await scheduleRest(logged, seconds, sound);
    }

    const rested =
      seconds > 0
        ? beginRest(logged, seconds, Date.now(), notificationId, exercise.id)
        : logged;

    write(rested);
    queueAll(rested);
    set({ draft: rested });
  },

  undo: async () => {
    const draft = get().draft;
    if (!draft) return;

    await clearAlarm(draft);

    const next = endRest(undoLastSet(draft));
    write(next);
    queueAll(next);
    set({ draft: next });
  },

  changeImage: (exerciseId, imageUrl) => {
    const draft = get().draft;
    if (!draft) return;

    const next = setImage(draft, exerciseId, imageUrl);
    write(next);
    set({ draft: next });
  },

  edit: (exerciseId, setId, change) => {
    const draft = get().draft;
    if (!draft) return;

    const next = editSet(draft, exerciseId, setId, change);
    write(next);
    queueAll(next);
    set({ draft: next });
  },

  skip: async (exerciseId, reason) => {
    const draft = get().draft;
    if (!draft) return;

    await clearAlarm(draft);

    const next = endRest(skipExercise(draft, exerciseId, reason));
    write(next);
    queueAll(next);
    set({ draft: next });
  },

  markDone: async (exerciseId) => {
    const draft = get().draft;
    if (!draft) return;

    await clearAlarm(draft);

    const next = endRest(markExerciseDone(draft, exerciseId));
    write(next);
    queueAll(next);
    set({ draft: next });
  },

  restFor: async (exerciseId) => {
    const { draft, sound } = get();
    if (!draft) return;

    const exercise = draft.exercises.find((entry) => entry.id === exerciseId);
    const seconds = exercise?.target.restSeconds ?? 0;
    if (seconds <= 0) return;

    await clearAlarm(draft);

    const notificationId = await scheduleRest(draft, seconds, sound);
    const next = beginRest(draft, seconds, Date.now(), notificationId, exerciseId);

    write(next);
    set({ draft: next });
  },

  resume: (exerciseId) => {
    const draft = get().draft;
    if (!draft) return;

    const next = resumeExercise(draft, exerciseId);
    write(next);
    queueAll(next);
    set({ draft: next });
  },

  saveNote: (exerciseId, note) => {
    const draft = get().draft;
    if (!draft) return;

    const exercise = draft.exercises.find((entry) => entry.id === exerciseId);
    if (!exercise) return;

    const next = writeNote(draft, exerciseId, note);
    write(next);
    enqueue('exercise_notes', `${draft.userId}:${exercise.exerciseId}`, {
      user_id: draft.userId,
      exercise_id: exercise.exerciseId,
      text: note,
    });
    set({ draft: next });
  },

  focus: (exerciseId) => {
    const draft = get().draft;
    if (!draft) return;

    const next = focusExercise(draft, exerciseId);
    write(next);
    set({ draft: next });
  },

  nudge: async (deltaSeconds) => {
    const { draft, sound } = get();
    if (!draft || draft.rest.status !== 'running') return;

    const next = await reschedule(draft, nudgeRest(draft, deltaSeconds, Date.now()), sound);

    write(next);
    set({ draft: next });
  },

  extend: async (seconds, exerciseId) => {
    const { draft, sound } = get();
    if (!draft) return;

    if (draft.rest.status !== 'running') {
      const owner = exerciseId ?? null;
      const notificationId = await scheduleRest(draft, seconds, sound);
      const started = beginRest(draft, seconds, Date.now(), notificationId, owner);

      write(started);
      set({ draft: started });
      return;
    }

    const next = await reschedule(draft, stretchRest(draft, seconds, Date.now()), sound);

    write(next);
    set({ draft: next });
  },

  elapse: () => {
    const draft = get().draft;
    if (!draft || draft.rest.status !== 'running') return;
    if (!readRest(draft.rest, Date.now()).done) return;

    // The alarm fired on its own schedule, so there is nothing left to cancel here.
    const next = endRest(draft);

    write(next);
    set({ draft: next });
  },

  stopRest: async () => {
    const draft = get().draft;
    if (!draft) return;

    await clearAlarm(draft);

    const next = endRest(draft);
    write(next);
    set({ draft: next });
  },

  finish: async (status, checkIn) => {
    const draft = get().draft;
    if (!draft) return;

    await clearAlarm(draft);
    queueAll(draft, { status, ...checkIn });
    write(null);
    set({ draft: null });
  },

  discard: async () => {
    const draft = get().draft;
    if (!draft) return;

    await clearAlarm(draft);
    queueAll(draft, {
      status: 'discarded',
      effort: null,
      energy: null,
      sleep: null,
      notes: null,
    });
    write(null);
    set({ draft: null });
  },
}));
