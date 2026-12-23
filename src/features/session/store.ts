import { randomUUID } from 'expo-crypto';
import { z } from 'zod';
import { create } from 'zustand';

import {
  cancelAlarm,
  cancelRestAlarms,
  restAlarmId,
  scheduleAlarm,
  REST_CATEGORY_ID,
  type RestSound,
} from '@/lib/notifications';
import { localDateToday } from '@/lib/local-date';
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
  setLoadOn,
  skipExercise,
  lastSetOf,
  undoLastSet,
  writeNote,
  DOUBLE_TAP_GUARD_MS,
  plannedLog,
  type ImageChange,
  type LogInput,
} from './actions';
import { defaultValue, sessionDraftSchema, type SessionDraft } from './model';
import { queueAll, queueUndoneSet, type CheckIn, type FinishStatus } from './persist';
import { isClockImplausible, read as readRest, skipRest } from './rest-timer';

/** When the list last logged a set from its rest row. */
let lastPlanned = 0;

const DRAFT_KEY = 'session.draft';
const SOUND_KEY = 'session.sound';

const soundSchema = z.enum(['twoBeeps', 'soft']);

/** The sound of the workout on the phone survives the process, like the workout does. */
function readSound(): RestSound {
  return readJson(appStorage, SOUND_KEY, soundSchema) ?? 'twoBeeps';
}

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

  // An idle rest is kept as it is, with the generation that just ended: the alarm's
  // button may be what opened the app, and it is answered against that generation.
  if (
    draft.rest.status === 'running' &&
    (isClockImplausible(draft.rest, now) || readRest(draft.rest, now).done)
  ) {
    return { ...draft, rest: skipRest(draft.rest) };
  }

  // A rest saved by a build before generations booked its alarm under a random id. It
  // gets an identity now, and the sweep cancels the old alarm by its category.
  if (draft.rest.status === 'running' && draft.rest.restId === '') {
    return { ...draft, rest: { ...draft.rest, restId: nextRestId(), notificationId: null } };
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

  const kept = withoutUndone(draft);
  if (kept !== draft) {
    write(kept);
  }

  if (closedIfOver(kept)) {
    return null;
  }

  queueAll(kept);
  return kept;
}

/**
 * A workout left open on a day that has passed is over, whatever the phone still
 * holds. It closes itself on the way in, as partial when something was logged and as
 * discarded when nothing was, so the bar never counts a session in days.
 */
function closedIfOver(draft: SessionDraft): boolean {
  if (draft.localDate >= localDateToday()) {
    return false;
  }

  const logged = draft.exercises.some((exercise) => exercise.sets.length > 0);

  queueAll(endRest(draft), {
    status: logged ? 'partial' : 'discarded',
    effort: null,
    energy: null,
    sleep: null,
    notes: null,
  });

  write(null);
  return true;
}

/**
 * Undo queues the mark first and saves the draft second. A draft that still holds a
 * set whose mark is queued is one the process died in between: the undo stands.
 */
function withoutUndone(draft: SessionDraft): SessionDraft {
  const marked = new Set(
    readQueue()
      .filter((entry) => entry.table === 'set_logs' && entry.payload.deleted_at != null)
      .map((entry) => entry.rowId),
  );

  if (marked.size === 0) {
    return draft;
  }

  const touched = new Set<string>();
  const exercises = draft.exercises.map((exercise) => {
    const sets = exercise.sets.filter((set) => !marked.has(set.id));
    if (sets.length === exercise.sets.length) return exercise;

    touched.add(exercise.id);
    return {
      ...exercise,
      sets,
      status: exercise.status === 'done' ? ('pending' as const) : exercise.status,
    };
  });

  if (touched.size === 0) {
    return draft;
  }

  const next = { ...draft, exercises };
  // The rest the undone set started ends with it, as it does when Undo runs through.
  const ownRest =
    draft.rest.status === 'running' &&
    (draft.rest.exerciseId === null || touched.has(draft.rest.exerciseId));

  return ownRest ? endRest(next) : next;
}

/**
 * Runs at import, before any account is known and before the first flush can send
 * what is queued. A draft whose close is already queued is dropped, so nothing can
 * replay it after the close has left; a set whose undo mark is queued leaves the draft,
 * so the mark cannot be sent and forgotten while the set is still on screen. Both are
 * safe for any account: the close and the mark belong to that very draft.
 */
function dropClosedDraft(): void {
  const draft = read();

  if (!draft) {
    return;
  }

  if (closedInQueue(draft.id)) {
    write(null);
    return;
  }

  const kept = withoutUndone(draft);
  if (kept !== draft) {
    write(kept);
  }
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

/**
 * A new identity for a rest. The counter keeps it unique within the process and the
 * random part across launches, even after the clock was set back.
 */
function nextRestId(): string {
  generation += 1;
  const random = Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}${generation.toString(36)}${random}`;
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
  /** The sound the rest alarm uses, from settings, kept on the phone with the workout. */
  sound: RestSound;
  /** The last rest could not book its alarm. The clock still counts; the lock screen will not ring. */
  alarmFailed: boolean;
  /**
   * The account has been resolved. Until then the workout on the phone is not shown,
   * queued or booked, since it may belong to an account that is not the one signing in.
   */
  ready: boolean;
  /** The account resolved, or null when signed out. Meaningful only once `ready`. */
  account: string | null;
};

type Actions = {
  /**
   * Opens a new workout, and says whether it did. It is refused before the account is
   * known, for another account, and while this account already has one open on the
   * phone, so a slow sign-in can never let a new workout write over the saved one.
   */
  start: (draft: SessionDraft, sound?: RestSound) => boolean;
  finishWarmup: () => void;
  /** Logs a set and, when the set closes, starts the rest the phase asked for. */
  completeSet: (input: Omit<LogInput, 'setId' | 'completedAt'>) => Promise<void>;
  /** Takes back the last set of one exercise, the one on screen. */
  undo: (exerciseId: string) => Promise<void>;
  edit: (exerciseId: string, setId: string, change: Parameters<typeof editSet>[3]) => void;
  skip: (exerciseId: string, reason: string | null) => Promise<void>;
  markDone: (exerciseId: string) => Promise<void>;
  /** Starts the rest that belongs to one exercise, without logging anything. */
  restFor: (exerciseId: string) => Promise<void>;
  /**
   * Logs the next set (or side) as the phase asks for it, with the load of the set
   * before, and starts its rest: the list has no stepper, so its rest row stands for the
   * set just done. When `plannedLog` has nothing to record, it only rests.
   */
  logPlanned: (exerciseId: string) => Promise<void>;
  resume: (exerciseId: string) => void;
  /** Saves what I wrote about a movement, against the movement itself. */
  saveNote: (exerciseId: string, note: string) => void;
  /** The picture of a movement, replaced while the workout is open. */
  changeImage: (exerciseId: string, change: ImageChange) => void;
  /** Puts one load on every set of an exercise that is already in, and saves it. */
  changeLoad: (exerciseId: string, addedLoadKg: number | null) => void;
  focus: (exerciseId: string) => void;
  nudge: (deltaSeconds: number) => Promise<void>;
  /**
   * Buys more rest from now, which is what the alarm's own button does. The rest it
   * belonged to has usually just ended, so this starts a new one when none is running.
   */
  extend: (
    seconds: number,
    exerciseId: string | null,
    origin?: { sessionId: string; restId: string },
  ) => Promise<boolean>;
  /** The sound changed in settings: the alarm owed is booked again on the new one. */
  setSound: (sound: RestSound) => Promise<void>;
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
  /**
   * The account is known. Shows its own workout and only then touches the alarms, so a
   * launch never books an alarm for a workout another account is about to hide.
   */
  signedIn: (userId: string) => Promise<void>;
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
      ...(draft.rest.status === 'running' ? { restId: draft.rest.restId } : {}),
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

/** The alarm the committed state is owed: one, for a rest still running, or none. */
function owedAlarm(draft: SessionDraft | null): string | null {
  return draft?.rest.status === 'running' && draft.rest.endsAt > Date.now()
    ? restAlarmId(draft.id, draft.rest.restId)
    : null;
}

dropClosedDraft();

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
   * Brings the alarms on the phone in line with the rest that is now committed: every
   * rest alarm but the owed one is cancelled, and the owed one is booked unless Android
   * already holds it. It is booked under the rest's own identity, so booking twice
   * replaces instead of ringing twice. An answer from Android that comes back after
   * the rest moved, ended or the workout closed cancels the alarm instead of taking it.
   */
  const reconcile = async () => {
    let present = false;

    try {
      present = await cancelRestAlarms(() => owedAlarm(get().draft));
    } catch {
      // A sweep that fails leaves an alarm that rings once for nothing.
    }

    const current = get().draft;
    const identifier = owedAlarm(current);

    if (!current || !identifier || current.rest.status !== 'running') return;
    if (present && current.rest.notificationId === identifier) return;

    const stillOwed = () => owedAlarm(get().draft) === identifier;

    try {
      await scheduleRest(current, current.rest.endsAt, identifier, get().sound);
    } catch {
      // Only the rest this booking was for can be silent because of it.
      if (stillOwed()) {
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

  /**
   * One reconciliation at a time, each reading the state as it is when its turn comes,
   * so an older one can never cancel what a newer rest booked.
   */
  let settling: Promise<void> = Promise.resolve();
  const settle = (): Promise<void> => {
    const turn = settling.then(reconcile);
    settling = turn.catch(() => undefined);
    return turn;
  };

  /** A new rest, booked fresh, so a failure flagged for the last one is not carried over. */
  const begin = (next: SessionDraft, queue: boolean) => {
    set({ alarmFailed: false });
    commit(next, queue);
  };

  return {
    draft: null,
    sound: readSound(),
    alarmFailed: false,
    ready: false,
    account: null,

    start: (draft, sound = 'twoBeeps') => {
      const { ready, account, draft: open } = get();

      if (!ready || account !== draft.userId || open || read()?.userId === draft.userId) {
        return false;
      }

      writeJson(appStorage, SOUND_KEY, sound);
      set({ sound, alarmFailed: false });
      commit(draft, true);
      return true;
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
      await settle();
    },

    undo: async (exerciseId) => {
      const draft = get().draft;
      if (!draft) return;

      const undone = lastSetOf(draft, exerciseId);
      if (!undone) return;

      // A rest running for another exercise is not this set's rest, so it keeps going.
      const next = undoLastSet(draft, exerciseId);
      const otherRest =
        draft.rest.status === 'running' &&
        draft.rest.exerciseId !== null &&
        draft.rest.exerciseId !== exerciseId;

      // The mark goes first: if the process dies before the draft is saved, opening the
      // app finds the mark and drops the set, and a mark is never overwritten in the queue.
      queueUndoneSet(exerciseId, undone);
      commit(otherRest ? next : endRest(next), true);
      await settle();
    },

    changeImage: (exerciseId, change) => {
      const draft = get().draft;
      if (!draft) return;

      commit(setImage(draft, exerciseId, change), false);
    },

    changeLoad: (exerciseId, addedLoadKg) => {
      const draft = get().draft;
      if (!draft) return;

      commit(setLoadOn(draft, exerciseId, addedLoadKg), true);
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
      await settle();
    },

    markDone: async (exerciseId) => {
      const draft = get().draft;
      if (!draft) return;

      commit(endRest(markExerciseDone(draft, exerciseId)), true);
      await settle();
    },

    restFor: async (exerciseId) => {
      const draft = get().draft;
      if (!draft) return;

      const exercise = draft.exercises.find((entry) => entry.id === exerciseId);
      const seconds = exercise?.target.restSeconds ?? 0;
      if (seconds <= 0) return;

      begin(beginRest(draft, seconds, Date.now(), null, exerciseId, nextRestId()), false);
      await settle();
    },

    logPlanned: async (exerciseId) => {
      // The rows read as idle while a rest runs, so a second tap would log a second set.
      const at = Date.now();
      if (at - lastPlanned < DOUBLE_TAP_GUARD_MS) return;
      lastPlanned = at;

      const draft = get().draft;
      const exercise = draft?.exercises.find((entry) => entry.id === exerciseId);
      if (!draft || !exercise) return;

      if (plannedLog(exercise) === null) {
        await get().restFor(exerciseId);
        return;
      }

      await get().completeSet({
        exerciseId,
        value: defaultValue(exercise),
        addedLoadKg: lastSetOf(draft, exerciseId)?.addedLoadKg ?? null,
      });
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
      // An untouched field says nothing: sent, it would blank a note this phone never read.
      if (!exercise || exercise.note === note) return;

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
      await settle();
    },

    extend: async (seconds, exerciseId, origin) => {
      const draft = get().draft;
      if (!draft) return false;

      // An alarm's button speaks for one rest of one workout. Pressed for another, or a
      // second time for the same one, it is an answer to a question nobody is asking.
      if (origin) {
        const rest = draft.rest;
        const current = rest.status === 'running' ? rest.restId : rest.lastRestId;

        if (origin.sessionId !== draft.id || !origin.restId || origin.restId !== current) {
          return false;
        }
      }

      const next =
        draft.rest.status === 'running'
          ? regenerated(stretchRest(draft, seconds, Date.now()))
          : beginRest(draft, seconds, Date.now(), null, exerciseId ?? null, nextRestId());

      begin(next, false);
      await settle();
      return true;
    },

    setSound: async (sound) => {
      writeJson(appStorage, SOUND_KEY, sound);
      set({ sound });

      const draft = get().draft;
      if (!draft || draft.rest.status !== 'running') return;

      // The alarm already booked rings on the old channel; a new generation books it anew.
      begin(regenerated(draft), false);
      await settle();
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
      await settle();
    },

    finish: async (status, checkIn) => {
      const draft = get().draft;
      if (!draft) return;

      queueAll(draft, { status, ...checkIn });
      commit(null, false);
      await settle();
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
      await settle();
    },

    signedOut: async () => {
      const draft = get().draft ?? read();

      if (draft) {
        // Written with its rest over: its alarm is being cancelled, so a rest still marked
        // as running would come back on the next launch and never ring.
        write(endRest(draft));
      }

      set({ draft: null, ready: true, account: null });
      await settle();
    },

    signedIn: async (userId) => {
      if (get().draft?.userId !== userId) {
        const saved = read();
        set({ draft: saved?.userId === userId ? restore() : null });
      }

      set({ ready: true, account: userId });
      await settle();
    },
  };
});
