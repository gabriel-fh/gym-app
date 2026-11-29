import { cancelAlarm, cancelAlarmsWithPrefix, scheduleAlarm } from '@/lib/notifications';
import { appStorage } from '@/lib/storage';
import { clearQueue, readQueue } from '@/lib/sync-queue';

import { buildDraft, type WorkoutExerciseRow } from './build-draft';
import type { SessionDraft } from './model';
import { useSessionStore } from './store';

jest.mock('@/lib/notifications', () => ({
  REST_CATEGORY_ID: 'rest',
  scheduleAlarm: jest.fn(),
  cancelAlarm: jest.fn(),
  cancelAlarmsWithPrefix: jest.fn(),
}));

const schedule = scheduleAlarm as jest.MockedFunction<typeof scheduleAlarm>;
const cancel = cancelAlarm as jest.MockedFunction<typeof cancelAlarm>;
const sweep = cancelAlarmsWithPrefix as jest.MockedFunction<typeof cancelAlarmsWithPrefix>;

/** The native call hands back the identifier it was given, as Android does. */
const booked = async (options: { identifier?: string }) => options.identifier ?? 'random-id';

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
    localDate: '2026-11-23',
    weekNumber: 1,
    startedAt: '2026-11-23T10:00:00.000Z',
    exerciseIds: ['se-a', 'se-b'],
  });
}

/** A booking the test answers when it wants, to put a write in the middle of it. */
function deferred() {
  let resolve: (id: string) => void = () => undefined;
  let reject: (error: Error) => void = () => undefined;
  const promise = new Promise<string>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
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

type Launched = {
  draft: SessionDraft | null;
  queue: ReturnType<typeof readQueue>;
  scheduled: { identifier?: string }[];
  stored: string | undefined;
};

/**
 * A cold start: a fresh module registry, with its own in-memory MMKV and its own
 * notification mocks, on whatever the previous process left behind.
 */
async function launch(leftBehind: (storage: typeof appStorage) => void): Promise<Launched> {
  let result: Launched = { draft: null, queue: [], scheduled: [], stored: undefined };
  let settled: Promise<void> = Promise.resolve();
  let collect: () => Launched = () => result;

  jest.isolateModules(() => {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const storage: typeof import('@/lib/storage') = require('@/lib/storage');
    const queue: typeof import('@/lib/sync-queue') = require('@/lib/sync-queue');
    const alarms: typeof import('@/lib/notifications') = require('@/lib/notifications');
    (alarms.scheduleAlarm as jest.Mock).mockClear().mockImplementation(booked);
    (alarms.cancelAlarmsWithPrefix as jest.Mock).mockResolvedValue(undefined);

    leftBehind(storage.appStorage);

    const store: typeof import('./store') = require('./store');
    /* eslint-enable @typescript-eslint/no-require-imports */

    settled = store.useSessionStore.getState().reconcileAlarm();
    collect = () => ({
      draft: store.useSessionStore.getState().draft,
      queue: queue.readQueue(),
      scheduled: (alarms.scheduleAlarm as jest.Mock).mock.calls.map((call) => call[0]),
      stored: storage.appStorage.getString('session.draft'),
    });
  });

  await settled;
  result = collect();
  return result;
}

const LOG = { exerciseId: 'se-a', value: 10, addedLoadKg: null };

/** Lets pending promises run, so a booking is really in flight before the test interferes. */
const tick = () => new Promise((done) => setImmediate(done));

beforeEach(() => {
  schedule.mockReset();
  schedule.mockImplementation(booked);
  cancel.mockReset();
  cancel.mockResolvedValue(undefined);
  sweep.mockReset();
  sweep.mockResolvedValue(undefined);
  clearQueue();
  appStorage.remove('session.draft');
  useSessionStore.setState({ draft: null, alarmFailed: false });
  useSessionStore.getState().start(draft());
});

describe('session store and the rest alarm', () => {
  it('a set is kept when the alarm cannot be booked', async () => {
    schedule.mockRejectedValue(new Error('permission denied'));

    await useSessionStore.getState().completeSet(LOG);

    const state = useSessionStore.getState();
    expect(state.draft?.exercises[0].sets).toHaveLength(1);
    expect(stored()?.exercises[0].sets).toHaveLength(1);
    expect(readQueue().some((entry) => entry.table === 'set_logs')).toBe(true);
    expect(state.draft?.rest.status).toBe('running');
    expect(state.alarmFailed).toBe(true);
  });

  it('the alarm is booked under the identity of its rest, and rings at its end', async () => {
    await useSessionStore.getState().restFor('se-a');

    const rest = runningRest();
    const request = schedule.mock.calls[0][0];
    expect(request.identifier).toBe(`rest:session-1:${rest.restId}`);
    expect(request.at.getTime()).toBe(rest.endsAt);
    expect(rest.notificationId).toBe(request.identifier);
  });

  it('finishing while the alarm is being booked does not bring the workout back', async () => {
    const booking = deferred();
    schedule.mockReturnValue(booking.promise);

    const logging = useSessionStore.getState().completeSet(LOG);
    await tick();
    const identifier = schedule.mock.calls[0][0].identifier;
    await useSessionStore.getState().finish('completed', CHECK_IN);
    booking.resolve(identifier ?? '');
    await logging;

    expect(useSessionStore.getState().draft).toBeNull();
    expect(stored()).toBeNull();
    expect(cancel).toHaveBeenCalledWith(identifier);
    expect(sweep).toHaveBeenLastCalledWith('rest:session-1:', null);
  });

  it('a rest that moved sweeps every alarm of the session but its own', async () => {
    await useSessionStore.getState().restFor('se-a');
    const first = runningRest().restId;

    await useSessionStore.getState().extend(30, 'se-a');

    const second = runningRest();
    expect(second.restId).not.toBe(first);
    expect(sweep).toHaveBeenLastCalledWith('rest:session-1:', `rest:session-1:${second.restId}`);
    expect(second.notificationId).toBe(`rest:session-1:${second.restId}`);
  });

  it('stopping a rest whose alarm is still being booked leaves no alarm behind', async () => {
    const booking = deferred();
    schedule.mockReturnValue(booking.promise);

    const resting = useSessionStore.getState().restFor('se-a');
    const identifier = `rest:session-1:${runningRest().restId}`;
    await tick();
    await useSessionStore.getState().stopRest();
    booking.resolve(identifier);
    await resting;

    expect(sweep).toHaveBeenLastCalledWith('rest:session-1:', null);
    expect(cancel).toHaveBeenCalledWith(identifier);
  });

  it('an old booking that fails late does not mark the new rest as silent', async () => {
    const first = deferred();
    schedule.mockReturnValueOnce(first.promise).mockImplementation(booked);

    const resting = useSessionStore.getState().restFor('se-a');
    await tick();
    await useSessionStore.getState().extend(30, 'se-a');
    first.reject(new Error('late'));
    await resting;

    expect(useSessionStore.getState().alarmFailed).toBe(false);
    expect(runningRest().notificationId).not.toBeNull();
  });

  it('two bookings of the same rest, one failing after the other landed, leave it booked', async () => {
    const first = deferred();
    schedule.mockReturnValueOnce(first.promise).mockImplementation(booked);

    // Two settles for one rest: the launch reconcile and the action that started it.
    const resting = useSessionStore.getState().restFor('se-a');
    const reconciling = useSessionStore.getState().reconcileAlarm();
    await reconciling;
    first.reject(new Error('late'));
    await resting;

    expect(useSessionStore.getState().alarmFailed).toBe(false);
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

  it('a workout already closed in the queue stays closed', async () => {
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
  });

  it('a rest left without its alarm gets one, under the same identity', async () => {
    schedule.mockReturnValue(deferred().promise);
    void useSessionStore.getState().restFor('se-a');
    await tick();
    const rest = runningRest();
    const saved = JSON.stringify(useSessionStore.getState().draft);

    // The process died before the native call answered.
    const launched = await launch((storage) => storage.set('session.draft', saved));

    expect(launched.scheduled.map((request) => request.identifier)).toEqual([
      `rest:session-1:${rest.restId}`,
    ]);
  });
});

describe('signing out with a workout in progress', () => {
  it('ends the rest and hides the workout, but keeps it on the phone', async () => {
    await useSessionStore.getState().completeSet(LOG);

    await useSessionStore.getState().signedOut();

    expect(useSessionStore.getState().draft).toBeNull();
    expect(sweep).toHaveBeenLastCalledWith('rest:session-1:', null);
    expect(stored()?.exercises[0].sets).toHaveLength(1);
    expect(stored()?.rest.status).toBe('idle');
  });

  it('the same account signing back in finds its workout', async () => {
    await useSessionStore.getState().completeSet(LOG);
    await useSessionStore.getState().signedOut();

    useSessionStore.getState().signedIn('user-1');

    const back = useSessionStore.getState().draft;
    expect(back?.exercises[0].sets).toHaveLength(1);
    expect(back?.rest.status).toBe('idle');
  });

  it('another account signing in does not see it', () => {
    useSessionStore.getState().signedIn('user-2');

    expect(useSessionStore.getState().draft).toBeNull();
    expect(stored()?.id).toBe('session-1');
  });

  it('the owner being confirmed on launch leaves a running rest alone', async () => {
    await useSessionStore.getState().restFor('se-a');
    sweep.mockClear();

    useSessionStore.getState().signedIn('user-1');

    expect(useSessionStore.getState().draft?.rest.status).toBe('running');
    expect(sweep).not.toHaveBeenCalled();
  });
});
