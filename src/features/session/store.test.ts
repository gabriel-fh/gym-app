import { cancelAlarm, scheduleAlarm } from '@/lib/notifications';
import { appStorage } from '@/lib/storage';
import { clearQueue, readQueue } from '@/lib/sync-queue';

import { buildDraft, type WorkoutExerciseRow } from './build-draft';
import type { SessionDraft } from './model';
import { useSessionStore } from './store';

jest.mock('@/lib/notifications', () => ({
  REST_CATEGORY_ID: 'rest',
  scheduleAlarm: jest.fn(),
  cancelAlarm: jest.fn(),
}));

const schedule = scheduleAlarm as jest.MockedFunction<typeof scheduleAlarm>;
const cancel = cancelAlarm as jest.MockedFunction<typeof cancelAlarm>;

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
  const promise = new Promise<string>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function stored(): SessionDraft | null {
  const raw = appStorage.getString('session.draft');
  return raw ? (JSON.parse(raw) as SessionDraft) : null;
}

const LOG = { exerciseId: 'se-a', value: 10, addedLoadKg: null };

beforeEach(() => {
  schedule.mockReset();
  cancel.mockReset();
  cancel.mockResolvedValue(undefined);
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

  it('finishing while the alarm is being booked does not bring the workout back', async () => {
    const booking = deferred();
    schedule.mockReturnValue(booking.promise);

    const logging = useSessionStore.getState().completeSet(LOG);
    await useSessionStore.getState().finish('completed', CHECK_IN);
    booking.resolve('alarm-1');
    await logging;

    expect(useSessionStore.getState().draft).toBeNull();
    expect(stored()).toBeNull();
    expect(cancel).toHaveBeenCalledWith('alarm-1');
  });

  it('an alarm booked for a rest that has since moved is cancelled', async () => {
    const first = deferred();
    schedule.mockReturnValueOnce(first.promise).mockResolvedValueOnce('alarm-2');

    const resting = useSessionStore.getState().restFor('se-a');
    await useSessionStore.getState().extend(30, 'se-a');
    first.resolve('alarm-1');
    await resting;

    const rest = useSessionStore.getState().draft?.rest;
    expect(rest?.status === 'running' && rest.notificationId).toBe('alarm-2');
    expect(cancel).toHaveBeenCalledWith('alarm-1');
  });

  it('the alarm rings at the instant the rest ends', async () => {
    schedule.mockResolvedValue('alarm-1');

    await useSessionStore.getState().restFor('se-a');

    const rest = useSessionStore.getState().draft?.rest;
    if (rest?.status !== 'running') {
      throw new Error('rest is not running');
    }
    expect(schedule.mock.calls[0][0].at.getTime()).toBe(rest.endsAt);
    expect(rest.notificationId).toBe('alarm-1');
  });
});

describe('opening the app on a workout in progress', () => {
  it('queues the draft again, in case the process died between the two writes', () => {
    const saved = JSON.stringify(useSessionStore.getState().draft);
    let queued: string[] = [];

    // A fresh module registry is a fresh launch, with its own in-memory MMKV.
    jest.isolateModules(() => {
      /* eslint-disable @typescript-eslint/no-require-imports */
      const storage: typeof import('@/lib/storage') = require('@/lib/storage');
      const queue: typeof import('@/lib/sync-queue') = require('@/lib/sync-queue');
      storage.appStorage.set('session.draft', saved);

      require('./store');
      /* eslint-enable @typescript-eslint/no-require-imports */

      queued = queue.readQueue().map((entry) => entry.table);
    });

    expect(queued).toContain('sessions');
  });
});

describe('signing out with a workout in progress', () => {
  it('cancels the alarm and hides the workout, but keeps it on the phone', async () => {
    schedule.mockResolvedValue('alarm-1');
    await useSessionStore.getState().completeSet(LOG);

    await useSessionStore.getState().signedOut();

    expect(useSessionStore.getState().draft).toBeNull();
    expect(cancel).toHaveBeenCalledWith('alarm-1');
    expect(stored()?.exercises[0].sets).toHaveLength(1);
  });

  it('the same account signing back in finds its workout, without the rest it left', async () => {
    schedule.mockResolvedValue('alarm-1');
    await useSessionStore.getState().completeSet(LOG);
    await useSessionStore.getState().signedOut();

    useSessionStore.getState().signedIn('user-1');

    const back = useSessionStore.getState().draft;
    expect(back?.exercises[0].sets).toHaveLength(1);
    // Its alarm was cancelled on the way out, so a rest still marked running would never ring.
    expect(back?.rest.status).toBe('idle');
  });

  it('another account signing in does not see it', async () => {
    useSessionStore.getState().signedIn('user-2');

    expect(useSessionStore.getState().draft).toBeNull();
    expect(stored()?.id).toBe('session-1');
  });

  it('the owner being confirmed on launch leaves a running rest alone', async () => {
    schedule.mockResolvedValue('alarm-1');
    await useSessionStore.getState().restFor('se-a');

    useSessionStore.getState().signedIn('user-1');

    expect(useSessionStore.getState().draft?.rest.status).toBe('running');
    expect(cancel).not.toHaveBeenCalled();
  });
});
