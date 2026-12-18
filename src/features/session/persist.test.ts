import { appStorage } from '@/lib/storage';
import { clearQueue, readQueue } from '@/lib/sync-queue';

import { logSet } from './actions';
import { buildDraft, type WorkoutExerciseRow } from './build-draft';
import { queueAll } from './persist';
import type { SessionDraft } from './model';

function row(id: string, position: number): WorkoutExerciseRow {
  return {
    id: `pwe-${id}`,
    exercise_id: `ex-${id}`,
    position,
    sets: 4,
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

const CODES = ['a', 'b', 'c', 'd', 'e', 'f'];

function full(): SessionDraft {
  let draft = buildDraft(
    CODES.map((code, index) => row(code, index + 1)),
    [],
    {
      sessionId: 'session-1',
      userId: 'user-1',
      programId: 'program-1',
      programWorkoutId: 'workout-1',
      workoutCode: 'A',
      workoutName: 'Barra e empurrar',
      localDate: '2026-12-18',
      weekNumber: 1,
      startedAt: '2026-12-18T10:00:00.000Z',
      exerciseIds: CODES.map((code) => `se-${code}`),
    },
  );

  for (const code of CODES) {
    for (let index = 0; index < 4; index += 1) {
      draft = logSet(draft, {
        exerciseId: `se-${code}`,
        setId: `set-${code}-${index}`,
        value: 10,
        completedAt: new Date(Date.UTC(2026, 11, 18, 10, index)).toISOString(),
      });
    }
  }

  return draft;
}

describe('queueing a whole session', () => {
  it('writes the queue once, however many sets are in', () => {
    clearQueue();
    const draft = full();
    const writes = jest.spyOn(appStorage, 'set');

    queueAll(draft);

    // The session, six exercises and twenty-four sets, in one write of the queue.
    expect(writes.mock.calls.filter((call) => call[0] === 'sync.queue')).toHaveLength(1);
    expect(readQueue()).toHaveLength(31);
    writes.mockRestore();
  });

  it('does not queue a row again as it already stands', () => {
    clearQueue();
    const draft = full();
    queueAll(draft);
    const before = readQueue();

    queueAll(draft);

    expect(readQueue()).toEqual(before);
  });
});
