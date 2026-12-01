import {
  buildDraft,
  type DraftContext,
  type OverrideRow,
  type WorkoutExerciseRow,
} from './build-draft';

function exerciseRow(overrides: Partial<WorkoutExerciseRow> = {}): WorkoutExerciseRow {
  return {
    id: 'pwe-1',
    exercise_id: 'ex-1',
    position: 1,
    sets: 5,
    reps_min: 2,
    reps_max: 2,
    seconds_min: null,
    seconds_max: null,
    rest_seconds: 150,
    rir_target: null,
    tempo: null,
    notes: 'Metade do seu máximo.',
    exercise: {
      id: 'ex-1',
      name: 'Barra pronada',
      cues: ['Queixo acima da barra'],
      tracking: 'reps',
      per_side: false,
    },
    ...overrides,
  };
}

function context(overrides: Partial<DraftContext> = {}): DraftContext {
  return {
    sessionId: 'session-1',
    userId: 'user-1',
    programId: 'program-1',
    programWorkoutId: 'workout-1',
    workoutCode: 'A',
    workoutName: 'Barra e empurrar',
    localDate: '2026-11-23',
    weekNumber: 1,
    startedAt: '2026-11-23T10:00:00.000Z',
    exerciseIds: ['se-1', 'se-2', 'se-3'],
    ...overrides,
  };
}

describe('buildDraft', () => {
  it('keeps the phase order whatever order the rows arrive in', () => {
    const draft = buildDraft(
      [
        exerciseRow({ id: 'pwe-3', exercise_id: 'ex-3', position: 3 }),
        exerciseRow({ id: 'pwe-1', exercise_id: 'ex-1', position: 1 }),
        exerciseRow({ id: 'pwe-2', exercise_id: 'ex-2', position: 2 }),
      ],
      [],
      context(),
    );

    expect(draft.exercises.map((exercise) => exercise.exerciseId)).toEqual([
      'ex-1',
      'ex-2',
      'ex-3',
    ]);
    expect(draft.exercises.map((exercise) => exercise.position)).toEqual([0, 1, 2]);
    expect(draft.exercises.map((exercise) => exercise.id)).toEqual(['se-1', 'se-2', 'se-3']);
  });

  it('takes the prescription of the phase when the week has no exception', () => {
    const draft = buildDraft([exerciseRow()], [], context({ weekNumber: 1 }));

    expect(draft.exercises[0].target).toMatchObject({
      sets: 5,
      repsMin: 2,
      repsMax: 2,
      restSeconds: 150,
    });
  });

  it("replaces only the fields the week's exception names", () => {
    const override: OverrideRow = {
      program_workout_exercise_id: 'pwe-1',
      week_number: 4,
      sets: 3,
      reps_min: null,
      reps_max: null,
      seconds_min: null,
      seconds_max: null,
      rest_seconds: null,
      rir_target: null,
      tempo: null,
      notes: null,
      label: 'leve',
    };

    const draft = buildDraft([exerciseRow()], [override], context({ weekNumber: 4 }));

    expect(draft.exercises[0].target).toMatchObject({
      sets: 3,
      // Untouched by the override, so the phase's own numbers stand.
      repsMin: 2,
      repsMax: 2,
      restSeconds: 150,
      notes: 'Metade do seu máximo.',
    });
  });

  it('ignores an exception written for another week', () => {
    const override: OverrideRow = {
      program_workout_exercise_id: 'pwe-1',
      week_number: 4,
      sets: 3,
      reps_min: null,
      reps_max: null,
      seconds_min: null,
      seconds_max: null,
      rest_seconds: null,
      rir_target: null,
      tempo: null,
      notes: null,
      label: 'leve',
    };

    const draft = buildDraft([exerciseRow()], [override], context({ weekNumber: 2 }));

    expect(draft.exercises[0].target.sets).toBe(5);
  });

  it('carries the exercise itself, not just its numbers', () => {
    const draft = buildDraft(
      [exerciseRow()],
      [],
      context({ imagePaths: { 'ex-1': 'catalog/x.webp' } }),
    );

    expect(draft.exercises[0]).toMatchObject({
      name: 'Barra pronada',
      cues: ['Queixo acima da barra'],
      tracking: 'reps',
      perSide: false,
      imagePath: 'catalog/x.webp',
      status: 'pending',
      sets: [],
    });
  });

  it('opens with nothing done and the rest idle', () => {
    const draft = buildDraft([exerciseRow()], [], context());

    expect(draft).toMatchObject({
      id: 'session-1',
      kind: 'workout',
      localDate: '2026-11-23',
      warmupDone: false,
      currentIndex: 0,
      rest: { status: 'idle' },
    });
  });
});
