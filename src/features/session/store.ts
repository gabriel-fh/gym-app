import { randomUUID } from 'expo-crypto';
import { create } from 'zustand';

import {
  cancelAlarm,
  cancelAlarmsWithPrefix,
  scheduleAlarm,
  REST_CATEGORY_ID,
  type RestSound,
} from '@/lib/notifications';
import { appStorage, readJson, writeJson } from '@/lib/storage';
import { enqueue, readQueue } from '@/lib/sync-queue';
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
import { restAlarmId, restAlarmPrefix } from './rest-alarm';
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

  if (!draft) {
    return null;
  }

  // Closing queues the close first and drops the draft second. A draft that is still
  // here with its close already queued is one the process died in between: the close
  // stands, and replaying the draft would reopen it with an empty check-in.
  if (closedInQueue(draft.id)) {
    write(null);
    return null;
  }

  queueAll(draft);
  return draft;
}

function closedInQueue(sessionId: string): boolean {
  return readQueue().some(
    (entry) =>
      entry.table === 'sessions' &&
      entry.rowId === sessionId &&
      typeof entry.payload.status === 'string' &&
      entry.payload.status !== 'in_progress',
  );
}

let generation = 0;

/** A new identity for a rest, unique within this process and across launches. */
function nextRestId(): string {
  generation += 1;
  return `${Date.now().toString(36)}${generation.toString(36)}`;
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
  /** Books the alarm a running rest is owed and cancels any the session no longer needs. */
  reconcileAlarm: () => Promise<void>;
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
function scheduleRest(
  draft: SessionDraft,
  endsAt: number,
  identifier: string,
  sound: RestSound,
): Promise<string> {
  const upcoming = currentExercise(draft);

  return scheduleAlarm({
    identifier,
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

/**
 * The same rest with a new generation and no alarm, because its end moved and the
 * alarm it had rings at the wrong instant now.
 */
function regenerated(draft: SessionDraft): SessionDraft {
  return draft.rest.status === 'running'
    ? { ...draft, rest: { ...draft.rest, notificationId: null, restId: nextRestId() } }
    : draft;
}

/** The alarm the committed state is owed, or null when no rest of this session runs. */
function owedAlarm(draft: SessionDraft | null, sessionId: string): string | null {
  return draft?.id === sessionId && draft.rest.status === 'running'
    ? restAlarmId(sessionId, draft.rest.restId)
    : null;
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
   * Brings the alarms of a session in line with the rest that is now committed. It
   * sweeps every alarm of the session but the one owed, then books that one under the
   * rest's own identity, so booking twice replaces instead of ringing twice. Any answer
   * from Android is checked against the state after it: a rest that moved, ended or a
   * workout that closed in the meantime cancels the alarm instead of taking it.
   */
  const settle = async (sessionId: string) => {
    try {
      await cancelAlarmsWithPrefix(restAlarmPrefix(sessionId), owedAlarm(get().draft, sessionId));
    } catch {
      // A sweep that fails leaves an alarm that rings once for nothing.
    }

    const current = get().draft;
    const identifier = owedAlarm(current, sessionId);

    if (!current || !identifier || current.rest.status !== 'running') return;
    if (current.rest.notificationId === identifier) return;

    const { endsAt } = current.rest;
    const stillOwed = () => owedAlarm(get().draft, sessionId) === identifier;

    try {
      await scheduleRest(current, endsAt, identifier, get().sound);
    } catch {
      // Only the rest this booking was for can be silent because of it, and not when
      // another booking of the same rest has already landed.
      const rest = get().draft?.rest;
      const landed = rest?.status === 'running' && rest.notificationId === identifier;
      if (stillOwed() && !landed) {
        set({ alarmFailed: true });
      }
      return;
    }

    const latest = get().draft;

    if (stillOwed() && latest?.rest.status === 'running') {
      const next = { ...latest, rest: { ...latest.rest, notificationId: identifier } };
      write(next);
      set({ draft: next, alarmFailed: false });
      return;
    }

    await cancelQuietly(identifier);
  };

  /** A new rest, booked fresh, so a failure flagged for the last one is not carried over. */
  const begin = (next: SessionDraft, queue: boolean) => {
    set({ alarmFailed: false });
    commit(next, queue);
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
      if (seconds > 0) {
        begin(beginRest(logged, seconds, Date.now(), null, exercise.id, nextRestId()), true);
      } else {
        commit(logged, true);
      }
      await settle(draft.id);
    },

    undo: async () => {
      const draft = get().draft;
      if (!draft) return;

      commit(endRest(undoLastSet(draft)), true);
      await settle(draft.id);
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
      await settle(draft.id);
    },

    markDone: async (exerciseId) => {
      const draft = get().draft;
      if (!draft) return;

      commit(endRest(markExerciseDone(draft, exerciseId)), true);
      await settle(draft.id);
    },

    restFor: async (exerciseId) => {
      const draft = get().draft;
      if (!draft) return;

      const exercise = draft.exercises.find((entry) => entry.id === exerciseId);
      const seconds = exercise?.target.restSeconds ?? 0;
      if (seconds <= 0) return;

      begin(beginRest(draft, seconds, Date.now(), null, exerciseId, nextRestId()), false);
      await settle(draft.id);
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

      begin(regenerated(nudgeRest(draft, deltaSeconds, Date.now())), false);
      await settle(draft.id);
    },

    extend: async (seconds, exerciseId) => {
      const draft = get().draft;
      if (!draft) return;

      const next =
        draft.rest.status === 'running'
          ? regenerated(stretchRest(draft, seconds, Date.now()))
          : beginRest(draft, seconds, Date.now(), null, exerciseId ?? null, nextRestId());

      begin(next, false);
      await settle(draft.id);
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
      await settle(draft.id);
    },

    finish: async (status, checkIn) => {
      const draft = get().draft;
      if (!draft) return;

      queueAll(draft, { status, ...checkIn });
      commit(null, false);
      await settle(draft.id);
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
      await settle(draft.id);
    },

    signedOut: async () => {
      const draft = get().draft;
      if (!draft) return;

      // Written with its rest over: its alarm is being cancelled, so a rest still marked
      // as running would come back on the next launch and never ring.
      write(endRest(draft));
      set({ draft: null });
      await settle(draft.id);
    },

    signedIn: (userId) => {
      const current = get().draft;

      // The owner, confirmed on launch: whatever is running keeps running.
      if (current?.userId === userId) return;

      if (current) {
        set({ draft: null });
        void settle(current.id);
      }

      const saved = restore();
      if (saved?.userId === userId) {
        set({ draft: saved });
        void settle(saved.id);
      }
    },

    reconcileAlarm: async () => {
      const draft = get().draft;
      if (draft) {
        await settle(draft.id);
      }
    },
  };
});
