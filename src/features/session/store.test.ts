import { localDateToday } from '@/lib/local-date';
import { appStorage } from '@/lib/storage';
import { clearQueue, readQueue } from '@/lib/sync-queue';

import { buildDraft, type WorkoutExerciseRow } from './build-draft';
import type { SessionDraft } from './model';
import { queueUndoneSet } from './persist';
import { useSessionStore } from './store';

type NativeRequest = {
  identifier: string;
  content: { categoryIdentifier?: string; data?: Record<string, unknown> };
  trigger: { channelId?: string; date?: Date };
};

/**
 * What Android holds. It outlives the process: a launch in a fresh module registry
 * finds the alarms the previous one left. A booking can be held open with `answers`,
 * to stand for a native call that has not come back yet.
 */
const mockNative = {
  scheduled: new Map<string, NativeRequest>(),
  booked: [] as NativeRequest[],
  answers: [] as (() => Promise<void>)[],
};

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationCategoryAsync: jest.fn(async () => null),
  deleteNotificationChannelAsync: jest.fn(async () => null),
  AndroidImportance: { MAX: 5, DEFAULT: 3 },
  AndroidNotificationVisibility: { PUBLIC: 1, PRIVATE: 0 },
  SchedulableTriggerInputTypes: { DATE: 'date', TIME_INTERVAL: 'timeInterval' },
  scheduleNotificationAsync: async (
    request: Omit<NativeRequest, 'identifier'> & { identifier?: string },
  ) => {
    const identifier = request.identifier ?? `random-${mockNative.booked.length + 1}`;
    const entry = { ...request, identifier };
    mockNative.booked.push(entry);
    mockNative.scheduled.set(identifier, entry);

    const answer = mockNative.answers.shift();
    if (answer) {
      try {
        await answer();
      } catch (error) {
        mockNative.scheduled.delete(identifier);
        throw error;
      }
    }
    return identifier;
  },
  cancelScheduledNotificationAsync: async (identifier: string) => {
    mockNative.scheduled.delete(identifier);
  },
  getAllScheduledNotificationsAsync: async () => [...mockNative.scheduled.values()],
}));

const CHECK_IN = { effort: null, energy: null, sleep: null, notes: null };

function row(id: string, position: number): WorkoutExerciseRow {
  return {
    id: `pwe-${id}`,
    exercise_id: `ex-${id}`,
    position,
    sets: 3,
    reps_min: 8,
    reps_max: 12,
    seconds_min: null,
    seconds_max: null,
    rest_seconds: 90,
    rir_target: null,
    tempo: null,
    notes: null,
    exercise: {
      id: `ex-${id}`,
      name: `Exercício ${id}`,
      cues: [],
      tracking: 'reps',
      per_side: false,
    },
  };
}

function draft(): SessionDraft {
  return buildDraft([row('a', 1), row('b', 2)], [], {
    sessionId: 'session-1',
    userId: 'user-1',
    programId: 'program-1',
    programWorkoutId: 'workout-1',
    workoutCode: 'A',
    workoutName: 'Barra e empurrar',
    localDate: localDateToday(),
    weekNumber: 1,
    startedAt: `${localDateToday()}T10:00:00.000Z`,
    exerciseIds: ['se-a', 'se-b'],
  });
}

/** A native answer the test gives when it wants, to put a write in the middle of a booking. */
function holdNextBooking() {
  let resolve: () => void = () => undefined;
  let reject: (error: Error) => void = () => undefined;
  const promise = new Promise<void>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  mockNative.answers.push(() => promise);
  return { resolve, reject };
}

function failNextBooking() {
  mockNative.answers.push(async () => {
    throw new Error('permission denied');
  });
}

/** Every alarm Android holds, by identifier. */
function alarms(): string[] {
  return [...mockNative.scheduled.keys()].sort();
}

function stored(): SessionDraft | null {
  const raw = appStorage.getString('session.draft');
  return raw ? (JSON.parse(raw) as SessionDraft) : null;
}

function runningRest() {
  const rest = useSessionStore.getState().draft?.rest;
  if (rest?.status !== 'running') {
    throw new Error('rest is not running');
  }
  return rest;
}

/** Lets pending promises run, so a booking is really in flight before the test interferes. */
const tick = () => new Promise((done) => setImmediate(done));

type Launched = {
  ready: boolean;
  draft: SessionDraft | null;
  queue: ReturnType<typeof readQueue>;
  stored: string | undefined;
};

/**
 * A cold start: a fresh module registry with its own in-memory MMKV, on whatever the
 * previous process left in storage, and the same Android underneath. The account is
 * resolved the way the session provider does it.
 */
async function launch(
  leftBehind: (storage: typeof appStorage) => void,
  account: string | null | 'pending' = 'user-1',
): Promise<Launched> {
  let resolved: Promise<void> = Promise.resolve();
  let collect: () => Launched = () => ({
    ready: false,
    draft: null,
    queue: [],
    stored: undefined,
  });

  jest.isolateModules(() => {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const storage: typeof import('@/lib/storage') = require('@/lib/storage');
    const queue: typeof import('@/lib/sync-queue') = require('@/lib/sync-queue');

    leftBehind(storage.appStorage);

    const store: typeof import('./store') = require('./store');
    /* eslint-enable @typescript-eslint/no-require-imports */

    const session = store.useSessionStore.getState();
    if (account !== 'pending') {
      resolved = account ? session.signedIn(account) : session.signedOut();
    }
    collect = () => ({
      ready: store.useSessionStore.getState().ready,
      draft: store.useSessionStore.getState().draft,
      queue: queue.readQueue(),
      stored: storage.appStorage.getString('session.draft'),
    });
  });

  await resolved;
  return collect();
}

function legacyRestAlarm(identifier: string): NativeRequest {
  return {
    identifier,
    content: { categoryIdentifier: 'rest_timer', data: { exerciseId: 'se-a' } },
    trigger: { channelId: 'rest-timer' },
  };
}

const LOG = { exerciseId: 'se-a', value: 10, addedLoadKg: null };

beforeEach(() => {
  mockNative.scheduled.clear();
  mockNative.booked.length = 0;
  mockNative.answers.length = 0;
  clearQueue();
  appStorage.remove('session.draft');
  appStorage.remove('session.sound');
  useSessionStore.setState({
    draft: null,
    sound: 'twoBeeps',
    alarmFailed: false,
    ready: true,
    account: 'user-1',
  });
  useSessionStore.getState().start(draft());
});

/** Another workout of the same account, as Today would build it on a second tap. */
function another(): SessionDraft {
  return { ...draft(), id: 'session-2' };
}

describe('session store and the rest alarm', () => {
  it('a set is kept when the alarm cannot be booked', async () => {
    failNextBooking();

    await useSessionStore.getState().completeSet(LOG);

    const state = useSessionStore.getState();
    expect(state.draft?.exercises[0].sets).toHaveLength(1);
    expect(stored()?.exercises[0].sets).toHaveLength(1);
    expect(readQueue().some((entry) => entry.table === 'set_logs')).toBe(true);
    expect(state.draft?.rest.status).toBe('running');
    expect(state.alarmFailed).toBe(true);
    expect(alarms()).toEqual([]);
  });

  it('the alarm is booked under the identity of its rest, and rings at its end', async () => {
    await useSessionStore.getState().restFor('se-a');

    const rest = runningRest();
    const identifier = `rest:session-1:${rest.restId}`;
    expect(alarms()).toEqual([identifier]);
    expect(mockNative.scheduled.get(identifier)?.trigger.date?.getTime()).toBe(rest.endsAt);
    expect(rest.notificationId).toBe(identifier);
  });

  it('finishing while the alarm is being booked leaves no alarm and no workout', async () => {
    const booking = holdNextBooking();

    const logging = useSessionStore.getState().completeSet(LOG);
    await tick();
    const finishing = useSessionStore.getState().finish('completed', CHECK_IN);
    booking.resolve();
    await Promise.all([logging, finishing]);

    expect(useSessionStore.getState().draft).toBeNull();
    expect(stored()).toBeNull();
    expect(alarms()).toEqual([]);
  });

  it('a rest that moved keeps only its own alarm', async () => {
    await useSessionStore.getState().restFor('se-a');
    const first = runningRest().restId;

    await useSessionStore.getState().extend(30, 'se-a');

    const second = runningRest();
    expect(second.restId).not.toBe(first);
    expect(alarms()).toEqual([`rest:session-1:${second.restId}`]);
  });

  it('a rest moved while its alarm is being booked ends with only the new alarm', async () => {
    const booking = holdNextBooking();

    const resting = useSessionStore.getState().restFor('se-a');
    await tick();
    const extending = useSessionStore.getState().extend(30, 'se-a');
    booking.resolve();
    await Promise.all([resting, extending]);

    expect(alarms()).toEqual([`rest:session-1:${runningRest().restId}`]);
  });

  it('stopping a rest whose alarm is still being booked leaves no alarm behind', async () => {
    const booking = holdNextBooking();

    const resting = useSessionStore.getState().restFor('se-a');
    await tick();
    const stopping = useSessionStore.getState().stopRest();
    booking.resolve();
    await Promise.all([resting, stopping]);

    expect(alarms()).toEqual([]);
  });

  it('an old booking that fails late does not mark the new rest as silent', async () => {
    const first = holdNextBooking();

    const resting = useSessionStore.getState().restFor('se-a');
    await tick();
    const extending = useSessionStore.getState().extend(30, 'se-a');
    first.reject(new Error('late'));
    await Promise.all([resting, extending]);

    expect(useSessionStore.getState().alarmFailed).toBe(false);
    expect(alarms()).toEqual([`rest:session-1:${runningRest().restId}`]);
  });

  it('leaves the test alarm and the reminders alone', async () => {
    mockNative.scheduled.set('test-1', {
      identifier: 'test-1',
      content: { data: { kind: 'test' } },
      trigger: { channelId: 'rest-timer' },
    });
    mockNative.scheduled.set('reminder-1', {
      identifier: 'reminder-1',
      content: { data: {} },
      trigger: { channelId: 'reminders' },
    });

    await useSessionStore.getState().restFor('se-a');
    await useSessionStore.getState().stopRest();

    expect(alarms()).toEqual(['reminder-1', 'test-1']);
  });
});

describe('the note of an exercise', () => {
  const notes = () => readQueue().filter((entry) => entry.table === 'exercise_notes');

  it('is kept with the workout and queued for the server', () => {
    useSessionStore.getState().saveNote('se-a', 'Usar magnésio');

    expect(stored()?.exercises[0].note).toBe('Usar magnésio');
    expect(notes().map((entry) => entry.payload)).toEqual([
      { user_id: 'user-1', exercise_id: 'ex-a', text: 'Usar magnésio' },
    ]);
  });

  it('left as it was, writes nothing over what the server holds', () => {
    useSessionStore.getState().saveNote('se-a', '');

    expect(notes()).toEqual([]);
  });
});

describe('starting the rest from the list', () => {
  let clock = 1_000_000;
  beforeEach(() => {
    // Each tap of a test comes well apart from the one before.
    jest.spyOn(Date, 'now').mockImplementation(() => (clock += 10_000));
  });
  afterEach(() => jest.restoreAllMocks());

  it('takes two quick taps as one set', async () => {
    // Both taps land at the same moment.
    const at = (clock += 10_000);
    jest.spyOn(Date, 'now').mockImplementation(() => at);

    await useSessionStore.getState().logPlanned('se-a');
    await useSessionStore.getState().logPlanned('se-a');

    expect(useSessionStore.getState().draft?.exercises[0].sets).toHaveLength(1);
    clock = at + 10_000;
  });

  it('logs the set the phase asks for and starts its rest', async () => {
    await useSessionStore.getState().logPlanned('se-a');

    const state = useSessionStore.getState();
    expect(state.draft?.exercises[0].sets.map((set) => set.reps)).toEqual([8]);
    expect(readQueue().some((entry) => entry.table === 'set_logs')).toBe(true);
    expect(state.draft?.rest.status).toBe('running');
  });

  it('keeps the load of the set before', async () => {
    await useSessionStore.getState().completeSet({ ...LOG, addedLoadKg: 5 });
    await useSessionStore.getState().stopRest();

    await useSessionStore.getState().logPlanned('se-a');

    expect(useSessionStore.getState().draft?.exercises[0].sets[1].addedLoadKg).toBe(5);
  });

  it('only rests for an exercise closed by hand', async () => {
    await useSessionStore.getState().markDone('se-a');

    await useSessionStore.getState().logPlanned('se-a');

    const state = useSessionStore.getState();
    expect(state.draft?.exercises[0].sets).toHaveLength(0);
    expect(state.draft?.rest.status).toBe('running');
  });

  it('only rests once every set the phase asks for is in', async () => {
    for (let index = 0; index < 3; index += 1) {
      await useSessionStore.getState().logPlanned('se-a');
    }
    await useSessionStore.getState().stopRest();

    await useSessionStore.getState().logPlanned('se-a');

    const state = useSessionStore.getState();
    expect(state.draft?.exercises[0].sets).toHaveLength(3);
    expect(state.draft?.rest.status).toBe('running');
  });
});

describe('opening the app', () => {
  it('queues the workout in progress again, sets included', async () => {
    await useSessionStore.getState().completeSet(LOG);
    const saved = JSON.stringify(useSessionStore.getState().draft);

    const launched = await launch((storage) => storage.set('session.draft', saved));

    expect(launched.draft?.exercises[0].sets).toHaveLength(1);
    expect(launched.queue.map((entry) => entry.table)).toEqual(
      expect.arrayContaining(['sessions', 'set_logs']),
    );
  });

  it('closes as partial a workout left open on a day that has passed', async () => {
    await useSessionStore.getState().completeSet(LOG);
    const open = useSessionStore.getState().draft;
    const saved = JSON.stringify({ ...open, localDate: '2026-11-23' });

    const launched = await launch((storage) => storage.set('session.draft', saved));

    expect(launched.draft).toBeNull();
    expect(launched.stored).toBeUndefined();
    expect(launched.queue.find((entry) => entry.table === 'sessions')?.payload.status).toBe(
      'partial',
    );
  });

  it('discards one left open on a day that has passed with nothing logged', async () => {
    const saved = JSON.stringify({ ...useSessionStore.getState().draft, localDate: '2026-11-23' });

    const launched = await launch((storage) => storage.set('session.draft', saved));

    expect(launched.draft).toBeNull();
    expect(launched.queue.find((entry) => entry.table === 'sessions')?.payload.status).toBe(
      'discarded',
    );
  });

  it('before the account is known, the workout is neither shown, queued nor booked', async () => {
    await useSessionStore.getState().restFor('se-a');
    const saved = JSON.stringify(useSessionStore.getState().draft);
    mockNative.scheduled.clear();
    const bookings = mockNative.booked.length;

    const launched = await launch((storage) => storage.set('session.draft', saved), 'pending');
    await tick();

    expect(launched.ready).toBe(false);
    expect(launched.draft).toBeNull();
    expect(launched.queue).toEqual([]);
    expect(launched.stored).toBeDefined();
    expect(mockNative.booked).toHaveLength(bookings);
  });

  it('a close already queued wins even if the queue is sent before the account is known', async () => {
    const saved = JSON.stringify(useSessionStore.getState().draft);

    const launched = await launch((storage) => {
      storage.set('session.draft', saved);
      storage.set(
        'sync.queue',
        JSON.stringify([
          {
            table: 'sessions',
            rowId: 'session-1',
            payload: { id: 'session-1', status: 'completed', effort: 7 },
            queuedAt: 1,
            revision: 3,
          },
        ]),
      );
    }, 'pending');

    // The close may leave in the first flush; the draft must not be there to reopen it.
    expect(launched.stored).toBeUndefined();
  });

  it('signed out, the saved rest is over on disk and the workout is kept', async () => {
    await useSessionStore.getState().completeSet(LOG);
    const saved = JSON.stringify(useSessionStore.getState().draft);

    const launched = await launch((storage) => storage.set('session.draft', saved), null);

    const kept = launched.stored ? (JSON.parse(launched.stored) as SessionDraft) : null;
    expect(launched.ready).toBe(true);
    expect(kept?.rest.status).toBe('idle');
    expect(kept?.exercises[0].sets).toHaveLength(1);
  });

  it('a workout already closed in the queue stays closed, and its alarm goes', async () => {
    await useSessionStore.getState().restFor('se-a');
    const saved = JSON.stringify(useSessionStore.getState().draft);

    // The process died after queueing the close and before removing the draft.
    const launched = await launch((storage) => {
      storage.set('session.draft', saved);
      storage.set(
        'sync.queue',
        JSON.stringify([
          {
            table: 'sessions',
            rowId: 'session-1',
            payload: { id: 'session-1', status: 'completed', effort: 7 },
            queuedAt: 1,
            revision: 3,
          },
        ]),
      );
    });

    expect(launched.draft).toBeNull();
    expect(launched.stored).toBeUndefined();
    expect(launched.queue[0].payload).toMatchObject({ status: 'completed', effort: 7 });
    expect(alarms()).toEqual([]);
  });

  it('an alarm left by a workout that closed before the sweep is cancelled', async () => {
    await useSessionStore.getState().restFor('se-a');
    const identifier = alarms()[0];

    // The process died after dropping the draft and before cancelling the alarm.
    await launch(() => undefined);

    expect(identifier).toMatch(/^rest:session-1:/);
    expect(alarms()).toEqual([]);
  });

  it('a rest left without its alarm gets one, under the same identity', async () => {
    const booking = holdNextBooking();
    const resting = useSessionStore.getState().restFor('se-a');
    await tick();
    const rest = runningRest();
    const saved = JSON.stringify(useSessionStore.getState().draft);
    // The process died before the native call answered, and Android never booked it.
    mockNative.scheduled.clear();

    await launch((storage) => storage.set('session.draft', saved));

    expect(alarms()).toEqual([`rest:session-1:${rest.restId}`]);
    booking.resolve();
    await resting;
  });

  it('a rest whose saved alarm Android no longer has is booked again', async () => {
    await useSessionStore.getState().restFor('se-a');
    const rest = runningRest();
    const saved = JSON.stringify(useSessionStore.getState().draft);
    mockNative.scheduled.clear();

    await launch((storage) => storage.set('session.draft', saved));

    expect(alarms()).toEqual([`rest:session-1:${rest.restId}`]);
  });

  it('a rest from the previous build trades its random alarm for one with an identity', async () => {
    await useSessionStore.getState().restFor('se-a');
    const current = useSessionStore.getState().draft;
    if (current?.rest.status !== 'running') throw new Error('rest is not running');
    const { restId: _restId, ...oldRest } = { ...current.rest, notificationId: 'random-7' };
    const saved = JSON.stringify({ ...current, rest: oldRest });
    mockNative.scheduled.clear();
    mockNative.scheduled.set('random-7', legacyRestAlarm('random-7'));

    const launched = await launch((storage) => storage.set('session.draft', saved));

    const rest = launched.draft?.rest;
    expect(rest?.status).toBe('running');
    expect(alarms()).toHaveLength(1);
    expect(alarms()[0]).toMatch(/^rest:session-1:.+/);
    expect(rest?.status === 'running' && rest.notificationId).toBe(alarms()[0]);
  });

  it('signed out, books nothing and cancels every rest alarm', async () => {
    await useSessionStore.getState().restFor('se-a');
    const saved = JSON.stringify(useSessionStore.getState().draft);
    mockNative.scheduled.set('random-7', legacyRestAlarm('random-7'));

    const launched = await launch((storage) => storage.set('session.draft', saved), null);

    expect(launched.draft).toBeNull();
    expect(alarms()).toEqual([]);
  });

  it('another account books nothing for the workout it cannot see', async () => {
    await useSessionStore.getState().restFor('se-a');
    const saved = JSON.stringify(useSessionStore.getState().draft);
    mockNative.scheduled.clear();

    const launched = await launch((storage) => storage.set('session.draft', saved), 'user-2');

    expect(launched.draft).toBeNull();
    expect(launched.stored).toBeDefined();
    expect(alarms()).toEqual([]);
  });
});

describe('starting a workout', () => {
  it('is refused while the account is not known yet, and the saved one survives', async () => {
    await useSessionStore.getState().completeSet(LOG);
    const saved = JSON.stringify(useSessionStore.getState().draft);
    let started = true;
    let afterSignIn: Launched | null = null;

    jest.isolateModules(() => {
      /* eslint-disable @typescript-eslint/no-require-imports */
      const storage: typeof import('@/lib/storage') = require('@/lib/storage');
      storage.appStorage.set('session.draft', saved);
      const store: typeof import('./store') = require('./store');
      const queue: typeof import('@/lib/sync-queue') = require('@/lib/sync-queue');
      /* eslint-enable @typescript-eslint/no-require-imports */

      started = store.useSessionStore.getState().start(another());
      void store.useSessionStore
        .getState()
        .signedIn('user-1')
        .then(() => {
          afterSignIn = {
            ready: store.useSessionStore.getState().ready,
            draft: store.useSessionStore.getState().draft,
            queue: queue.readQueue(),
            stored: storage.appStorage.getString('session.draft'),
          };
        });
    });
    await tick();
    await tick();

    expect(started).toBe(false);
    const launched = afterSignIn as Launched | null;
    expect(launched?.draft?.id).toBe('session-1');
    expect(launched?.draft?.exercises[0].sets).toHaveLength(1);
    expect(launched?.queue.some((entry) => entry.table === 'set_logs')).toBe(true);
  });

  it('is refused while a workout of the same account is open', () => {
    expect(useSessionStore.getState().start(another())).toBe(false);
    expect(useSessionStore.getState().draft?.id).toBe('session-1');
    expect(stored()?.id).toBe('session-1');
  });

  it('is refused for a workout of another account', async () => {
    await useSessionStore.getState().discard();

    expect(useSessionStore.getState().start({ ...another(), userId: 'user-2' })).toBe(false);
    expect(useSessionStore.getState().draft).toBeNull();
  });

  it('is accepted once the account is known and nothing is open', async () => {
    await useSessionStore.getState().discard();

    expect(useSessionStore.getState().start(another())).toBe(true);
    expect(stored()?.id).toBe('session-2');
  });
});

describe('signing out with a workout in progress', () => {
  it('ends the rest and hides the workout, but keeps it on the phone', async () => {
    await useSessionStore.getState().completeSet(LOG);

    await useSessionStore.getState().signedOut();

    expect(useSessionStore.getState().draft).toBeNull();
    expect(alarms()).toEqual([]);
    expect(stored()?.exercises[0].sets).toHaveLength(1);
    expect(stored()?.rest.status).toBe('idle');
  });

  it('the same account signing back in finds its workout', async () => {
    await useSessionStore.getState().completeSet(LOG);
    await useSessionStore.getState().signedOut();

    await useSessionStore.getState().signedIn('user-1');

    const back = useSessionStore.getState().draft;
    expect(back?.exercises[0].sets).toHaveLength(1);
    expect(back?.rest.status).toBe('idle');
  });

  it('another account signing in does not see it', async () => {
    await useSessionStore.getState().signedIn('user-2');

    expect(useSessionStore.getState().draft).toBeNull();
    expect(stored()?.id).toBe('session-1');
  });

  it('the owner being confirmed on launch leaves a running rest and its alarm alone', async () => {
    await useSessionStore.getState().restFor('se-a');
    const before = alarms();
    const bookings = mockNative.booked.length;

    await useSessionStore.getState().signedIn('user-1');

    expect(useSessionStore.getState().draft?.rest.status).toBe('running');
    expect(alarms()).toEqual(before);
    expect(mockNative.booked).toHaveLength(bookings);
  });
});

describe('undoing a set', () => {
  const setRows = () => readQueue().filter((entry) => entry.table === 'set_logs');

  it('takes back the set of the exercise on screen and leaves the rest of another running', async () => {
    await useSessionStore.getState().completeSet(LOG);
    await useSessionStore.getState().completeSet({ ...LOG, exerciseId: 'se-b' });
    const rest = runningRest();
    expect(rest.exerciseId).toBe('se-b');

    await useSessionStore.getState().undo('se-a');

    const state = useSessionStore.getState();
    expect(state.draft?.exercises[0].sets).toHaveLength(0);
    expect(state.draft?.exercises[1].sets).toHaveLength(1);
    expect(runningRest().restId).toBe(rest.restId);
    expect(alarms()).toEqual([`rest:session-1:${rest.restId}`]);
  });

  it('ends the rest that belongs to the set taken back', async () => {
    await useSessionStore.getState().completeSet(LOG);

    await useSessionStore.getState().undo('se-a');

    expect(useSessionStore.getState().draft?.rest.status).toBe('idle');
    expect(alarms()).toEqual([]);
  });

  it('queues the whole row marked as deleted, in the place of the copy still waiting', async () => {
    await useSessionStore.getState().completeSet(LOG);
    const undone = useSessionStore.getState().draft!.exercises[0].sets[0];
    const before = setRows().findIndex((entry) => entry.rowId === undone.id);

    await useSessionStore.getState().undo('se-a');

    const rows = setRows();
    const mark = rows.find((entry) => entry.rowId === undone.id);
    expect(rows.findIndex((entry) => entry.rowId === undone.id)).toBe(before);
    expect(mark?.payload).toMatchObject({
      id: undone.id,
      session_exercise_id: 'se-a',
      set_number: 1,
      reps: 10,
    });
    expect(typeof mark?.payload.deleted_at).toBe('string');
  });

  it('a set already sent gets its mark queued ahead of the set logged in its place', async () => {
    let next = 0;
    const uuid = jest
      .spyOn(jest.requireMock<{ randomUUID: () => string }>('expo-crypto'), 'randomUUID')
      .mockImplementation(() => `00000000-0000-4000-8000-${String(++next).padStart(12, '0')}`);
    await useSessionStore.getState().completeSet(LOG);
    const undone = useSessionStore.getState().draft!.exercises[0].sets[0];
    clearQueue();

    await useSessionStore.getState().undo('se-a');
    await useSessionStore.getState().completeSet(LOG);

    const redone = useSessionStore.getState().draft!.exercises[0].sets[0];
    const ids = setRows().map((entry) => entry.rowId);
    expect(redone.id).not.toBe(undone.id);
    expect(redone.setNumber).toBe(undone.setNumber);
    expect(ids.indexOf(undone.id)).toBeLessThan(ids.indexOf(redone.id));
    expect(
      setRows().find((entry) => entry.rowId === redone.id)?.payload.deleted_at,
    ).toBeUndefined();
    expect(uuid).toHaveBeenCalled();
    uuid.mockRestore();
  });

  it('a process that dies between the mark and the draft opens without the set', async () => {
    await useSessionStore.getState().completeSet(LOG);
    const draftNow = useSessionStore.getState().draft!;
    const undone = draftNow.exercises[0].sets[0];
    const saved = JSON.stringify(draftNow);
    queueUndoneSet('se-a', undone);
    const queued = JSON.stringify(readQueue());

    const launched = await launch((storage) => {
      storage.set('session.draft', saved);
      storage.set('sync.queue', queued);
    });

    expect(launched.draft?.exercises[0].sets).toHaveLength(0);
    expect(launched.draft?.rest.status).toBe('idle');
    const mark = launched.queue.find((entry) => entry.rowId === undone.id);
    expect(typeof mark?.payload.deleted_at).toBe('string');
  });

  it('the set leaves the saved draft before the account is known, ahead of any flush', async () => {
    await useSessionStore.getState().completeSet(LOG);
    const draftNow = useSessionStore.getState().draft!;
    expect(draftNow.rest.status).toBe('running');
    const saved = JSON.stringify(draftNow);
    queueUndoneSet('se-a', draftNow.exercises[0].sets[0]);
    const queued = JSON.stringify(readQueue());

    const launched = await launch((storage) => {
      storage.set('session.draft', saved);
      storage.set('sync.queue', queued);
    }, 'pending');

    const onDisk = JSON.parse(launched.stored ?? '{}') as SessionDraft;
    expect(onDisk.exercises[0].sets).toHaveLength(0);
    expect(onDisk.rest.status).toBe('idle');
  });

  it('does nothing for an exercise with no set', async () => {
    await useSessionStore.getState().completeSet(LOG);
    const queued = readQueue();

    await useSessionStore.getState().undo('se-b');

    expect(useSessionStore.getState().draft?.exercises[0].sets).toHaveLength(1);
    expect(readQueue()).toEqual(queued);
  });
});

describe('the alarm button answers only its own rest', () => {
  it('extends the rest it was booked for, once', async () => {
    await useSessionStore.getState().restFor('se-a');
    const rest = runningRest();
    const origin = { sessionId: 'session-1', restId: rest.restId };

    expect(await useSessionStore.getState().extend(30, 'se-a', origin)).toBe(true);
    const extended = runningRest();
    expect(extended.endsAt).toBeGreaterThan(rest.endsAt);

    expect(await useSessionStore.getState().extend(30, 'se-a', origin)).toBe(false);
    expect(runningRest().endsAt).toBe(extended.endsAt);
  });

  it('ignores an alarm of another workout', async () => {
    await useSessionStore.getState().restFor('se-a');
    const rest = runningRest();

    const answered = await useSessionStore
      .getState()
      .extend(30, 'se-a', { sessionId: 'session-old', restId: rest.restId });

    expect(answered).toBe(false);
    expect(runningRest().endsAt).toBe(rest.endsAt);
  });

  it('still answers the rest that just ended, and no older one', async () => {
    await useSessionStore.getState().restFor('se-a');
    const first = runningRest().restId;
    await useSessionStore.getState().stopRest();
    await useSessionStore.getState().restFor('se-a');
    const second = runningRest().restId;
    await useSessionStore.getState().stopRest();

    expect(
      await useSessionStore
        .getState()
        .extend(30, 'se-a', { sessionId: 'session-1', restId: first }),
    ).toBe(false);
    expect(useSessionStore.getState().draft?.rest.status).toBe('idle');

    expect(
      await useSessionStore
        .getState()
        .extend(30, 'se-a', { sessionId: 'session-1', restId: second }),
    ).toBe(true);
    expect(runningRest().exerciseId).toBe('se-a');
  });

  it('answers the alarm that opened the app cold after the rest was saved as over', async () => {
    await useSessionStore.getState().restFor('se-a');
    const restId = runningRest().restId;
    await useSessionStore.getState().stopRest();

    useSessionStore.setState({ draft: null, ready: false, account: null });
    await useSessionStore.getState().signedIn('user-1');

    expect(useSessionStore.getState().draft?.rest).toEqual({ status: 'idle', lastRestId: restId });
    expect(
      await useSessionStore.getState().extend(30, 'se-a', { sessionId: 'session-1', restId }),
    ).toBe(true);
  });

  it('books the alarm on the channel of the chosen sound, with its rest in the data', async () => {
    await useSessionStore.getState().setSound('soft');
    await useSessionStore.getState().restFor('se-a');

    const rest = runningRest();
    const request = mockNative.scheduled.get(`rest:session-1:${rest.restId}`);
    expect(request?.trigger.channelId).toBe('rest-timer-soft');
    expect(request?.content.data?.restId).toBe(rest.restId);
    expect(appStorage.getString('session.sound')).toBe('"soft"');

    await useSessionStore.getState().setSound('twoBeeps');
    const moved = runningRest();
    expect(moved.restId).not.toBe(rest.restId);
    expect(alarms()).toEqual([`rest:session-1:${moved.restId}`]);
    expect(mockNative.scheduled.get(alarms()[0])?.trigger.channelId).toBe('rest-timer-twoBeeps');
  });
});
