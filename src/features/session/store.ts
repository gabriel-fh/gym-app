import { randomUUID } from 'expo-crypto';
import { create } from 'zustand';

import { cancelAlarm, scheduleAlarm, REST_CATEGORY_ID, type RestSound } from '@/lib/notifications';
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
import type { RestState } from './rest-timer';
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

/**
 * The draft as the app left it. It is queued again on the way in: the draft and the
 * queue are two writes, and a process killed between them would otherwise leave a
 * set on the phone that never reaches the server. Queueing a row twice is harmless.
 */
function restore(): SessionDraft | null {
  const draft = read();

  if (draft) {
    queueAll(draft);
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
  /** The last rest could not book its alarm. The clock still counts; the lock screen will not ring. */
  alarmFailed: boolean;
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
  /**
   * Out of sight on sign-out, never deleted: the workout stays on the phone, its alarm
   * is cancelled, and it comes back when the same account signs in again.
   */
  signedOut: () => Promise<void>;
  /** Shows the saved workout only to the account it belongs to. */
  signedIn: (userId: string) => void;
};

async function cancelQuietly(notificationId: string | null): Promise<void> {
  if (!notificationId) return;

  try {
    await cancelAlarm(notificationId);
  } catch {
    // An alarm that cannot be cancelled rings once for nothing; the workout is unaffected.
  }
}

/**
 * The alarm carries what comes next, so the lock screen is enough to act on, and the
 * id of the exercise it belongs to, so tapping it lands on that exercise rather than
 * on whatever screen the app was left on. It rings at the rest's own `endsAt`, the
 * same instant the count on screen reaches zero.
 */
function scheduleRest(draft: SessionDraft, endsAt: number, sound: RestSound): Promise<string> {
  const upcoming = currentExercise(draft);

  return scheduleAlarm({
    at: new Date(endsAt),
    title: strings.notifications.restDoneTitle,
    body: upcoming
      ? `${upcoming.name}, série ${nextSet(upcoming).setNumber}`
      : strings.session.restOverLast,
    sound,
    category: REST_CATEGORY_ID,
    data: {
      ...(upcoming ? { exerciseId: upcoming.id } : {}),
      sessionId: draft.id,
      endsAt,
    },
  });
}

/** The rest without the alarm it had, because its end moved and that alarm is wrong now. */
function unbooked(draft: SessionDraft): SessionDraft {
  return draft.rest.status === 'running'
    ? { ...draft, rest: { ...draft.rest, notificationId: null } }
    : draft;
}

function bookedAlarm(rest: RestState | undefined): string | null {
  return rest?.status === 'running' ? rest.notificationId : null;
}

export const useSessionStore = create<State & Actions>((set, get) => {
  /**
   * Every change lands in MMKV and the queue first, synchronously, so nothing that
   * follows (an alarm that fails, a process that dies) can lose it.
   */
  const commit = (next: SessionDraft | null, queue: boolean) => {
    write(next);
    if (next && queue) {
      queueAll(next);
    }
    set({ draft: next });
  };

  /**
   * Brings the alarm in line with the rest that is now committed: cancels the one
   * the previous rest booked if it no longer fits, and books one for a running rest
   * that has none. A booking that comes back after the rest moved, ended or the
   * workout closed is cancelled instead of written over the newer state.
   */
  const settle = async (previous: SessionDraft | null) => {
    const current = get().draft;
    const old = bookedAlarm(previous?.rest);

    if (old && old !== bookedAlarm(current?.rest)) {
      await cancelQuietly(old);
    }

    if (!current || current.rest.status !== 'running' || current.rest.notificationId) {
      return;
    }

    const { endsAt } = current.rest;
    let notificationId: string;

    try {
      notificationId = await scheduleRest(current, endsAt, get().sound);
    } catch {
      set({ alarmFailed: true });
      return;
    }

    const latest = get().draft;

    if (
      latest?.id === current.id &&
      latest.rest.status === 'running' &&
      latest.rest.endsAt === endsAt &&
      latest.rest.notificationId === null
    ) {
      const next = { ...latest, rest: { ...latest.rest, notificationId } };
      write(next);
      set({ draft: next, alarmFailed: false });
      return;
    }

    await cancelQuietly(notificationId);
  };

  return {
    draft: restore(),
    sound: 'twoBeeps',
    alarmFailed: false,

    start: (draft, sound = 'twoBeeps') => {
      set({ sound, alarmFailed: false });
      commit(draft, true);
    },

    finishWarmup: () => {
      const draft = get().draft;
      if (!draft) return;

      commit(markWarmupDone(draft), false);
    },

    completeSet: async (input) => {
      const draft = get().draft;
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
      const seconds = willClose ? (exercise.target.restSeconds ?? 0) : 0;
      const next = seconds > 0 ? beginRest(logged, seconds, Date.now(), null, exercise.id) : logged;

      commit(next, true);
      await settle(draft);
    },

    undo: async () => {
      const draft = get().draft;
      if (!draft) return;

      commit(endRest(undoLastSet(draft)), true);
      await settle(draft);
    },

    changeImage: (exerciseId, imageUrl) => {
      const draft = get().draft;
      if (!draft) return;

      commit(setImage(draft, exerciseId, imageUrl), false);
    },

    edit: (exerciseId, setId, change) => {
      const draft = get().draft;
      if (!draft) return;

      commit(editSet(draft, exerciseId, setId, change), true);
    },

    skip: async (exerciseId, reason) => {
      const draft = get().draft;
      if (!draft) return;

      commit(endRest(skipExercise(draft, exerciseId, reason)), true);
      await settle(draft);
    },

    markDone: async (exerciseId) => {
      const draft = get().draft;
      if (!draft) return;

      commit(endRest(markExerciseDone(draft, exerciseId)), true);
      await settle(draft);
    },

    restFor: async (exerciseId) => {
      const draft = get().draft;
      if (!draft) return;

      const exercise = draft.exercises.find((entry) => entry.id === exerciseId);
      const seconds = exercise?.target.restSeconds ?? 0;
      if (seconds <= 0) return;

      commit(beginRest(draft, seconds, Date.now(), null, exerciseId), false);
      await settle(draft);
    },

    resume: (exerciseId) => {
      const draft = get().draft;
      if (!draft) return;

      commit(resumeExercise(draft, exerciseId), true);
    },

    saveNote: (exerciseId, note) => {
      const draft = get().draft;
      if (!draft) return;

      const exercise = draft.exercises.find((entry) => entry.id === exerciseId);
      if (!exercise) return;

      commit(writeNote(draft, exerciseId, note), false);
      enqueue('exercise_notes', `${draft.userId}:${exercise.exerciseId}`, {
        user_id: draft.userId,
        exercise_id: exercise.exerciseId,
        text: note,
      });
    },

    focus: (exerciseId) => {
      const draft = get().draft;
      if (!draft) return;

      commit(focusExercise(draft, exerciseId), false);
    },

    nudge: async (deltaSeconds) => {
      const draft = get().draft;
      if (!draft || draft.rest.status !== 'running') return;

      commit(unbooked(nudgeRest(draft, deltaSeconds, Date.now())), false);
      await settle(draft);
    },

    extend: async (seconds, exerciseId) => {
      const draft = get().draft;
      if (!draft) return;

      const next =
        draft.rest.status === 'running'
          ? unbooked(stretchRest(draft, seconds, Date.now()))
          : beginRest(draft, seconds, Date.now(), null, exerciseId ?? null);

      commit(next, false);
      await settle(draft);
    },

    elapse: () => {
      const draft = get().draft;
      if (!draft || draft.rest.status !== 'running') return;
      if (!readRest(draft.rest, Date.now()).done) return;

      // The alarm fired on its own schedule, so there is nothing left to cancel here.
      commit(endRest(draft), false);
    },

    stopRest: async () => {
      const draft = get().draft;
      if (!draft) return;

      commit(endRest(draft), false);
      await settle(draft);
    },

    finish: async (status, checkIn) => {
      const draft = get().draft;
      if (!draft) return;

      queueAll(draft, { status, ...checkIn });
      commit(null, false);
      await settle(draft);
    },

    discard: async () => {
      const draft = get().draft;
      if (!draft) return;

      queueAll(draft, {
        status: 'discarded',
        effort: null,
        energy: null,
        sleep: null,
        notes: null,
      });
      commit(null, false);
      await settle(draft);
    },

    signedOut: async () => {
      const draft = get().draft;
      set({ draft: null });
      await cancelQuietly(bookedAlarm(draft?.rest));
    },

    signedIn: (userId) => {
      const current = get().draft;

      // The owner, confirmed on launch: whatever is running keeps running.
      if (current?.userId === userId) return;

      if (current) {
        set({ draft: null });
        void cancelQuietly(bookedAlarm(current.rest));
      }

      // A workout hidden on sign-out lost its alarm then, so its rest is over.
      const saved = read();
      if (saved?.userId === userId) {
        set({ draft: endRest(saved) });
      }
    },
  };
});
