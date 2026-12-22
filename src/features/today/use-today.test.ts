import { buildToday, workoutOn, type TodayPlan } from './use-today';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const workout = (id: string, code: string) => ({
  id,
  programId: 'p',
  code,
  name: `Treino ${code}`,
  focus: [],
  estimatedMinutes: 50,
  exercises: [{ id: `${id}-1`, name: 'Barra', imageUrl: null, prescription: '5 séries de 3 reps' }],
});

const plan: TodayPlan = {
  programs: [
    {
      id: 'p',
      name: 'Fase 1',
      phase_number: 1,
      weeks: 4,
      starts_on: '2026-11-23',
      ends_on: '2026-12-20',
      status: 'active',
      week_offset: 0,
    },
  ],
  overrides: [
    {
      program_id: 'p',
      on_date: '2026-12-08',
      kind: 'rest',
      title: 'Folga',
      notes: null,
      program_workout_id: null,
    },
  ],
  workouts: [workout('a', 'A'), workout('b', 'B')],
  doneDates: [
    { programId: 'p', localDate: '2026-11-30' },
    { programId: 'p', localDate: '2026-11-30' },
  ],
};

describe('buildToday', () => {
  it('answers a later day from the plan saved on an earlier one', () => {
    const monday = buildToday(plan, '2026-11-30');
    const tuesday = buildToday(plan, '2026-12-01');

    // Monday was trained, so it asks for nothing more and points to Tuesday. This plan
    // does not say which workout was done, so the order starts at the first one.
    expect(monday.doneToday).toBe(true);
    expect(monday.item).toBeNull();
    expect(monday.next?.workout.code).toBe('A');
    expect(tuesday.item?.workout?.code).toBe('A');
    expect(tuesday.weekNumber).toBe(2);
  });

  it('moves to the next week and reads its exceptions', () => {
    const nextTuesday = buildToday(plan, '2026-12-08');

    expect(nextTuesday.weekNumber).toBe(3);
    expect(nextTuesday.item?.kind).toBe('rest');
    expect(nextTuesday.week.find((day) => day.date === '2026-12-08')?.kind).toBe('rest');
  });

  it('counts a day with two workouts once', () => {
    expect(buildToday(plan, '2026-12-01').weekDone).toBe(1);
  });

  it('offers nothing once the phase is over', () => {
    const after = buildToday(plan, '2026-12-22');

    expect(after.inPhase).toBe(false);
    expect(after.item).toBeNull();
    expect(after.program?.id).toBe('p');
  });

  it('runs the week from the weekday the phase started on', () => {
    const sunday = buildToday(
      { ...plan, programs: [{ ...plan.programs[0], starts_on: '2026-11-25' }] },
      '2026-11-29',
    );

    expect(sunday.week.map((day) => day.date)).toEqual([
      '2026-11-25',
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
    ]);
  });

  it('counts every day trained, whatever the day asked for', () => {
    const withExtra: TodayPlan = {
      ...plan,
      doneDates: [...plan.doneDates, { programId: 'p', localDate: '2026-12-02' }],
    };
    const today = buildToday(withExtra, '2026-12-03');

    expect(today.week.find((day) => day.date === '2026-12-02')?.done).toBe(true);
    expect(today.weekDone).toBe(2);
    // The two days trained and the days ahead that ask for a workout.
    expect(today.weekPlanned).toBe(5);
  });

  it('shows the next workout on a day off', () => {
    // Three days in a row trained, so the fourth is the day off and points at the fifth.
    const trained: TodayPlan = {
      ...plan,
      doneDates: [
        { programId: 'p', localDate: '2026-11-30' },
        { programId: 'p', localDate: '2026-12-01' },
        { programId: 'p', localDate: '2026-12-02' },
      ],
    };
    const off = buildToday(trained, '2026-12-03');

    expect(off.item?.kind).toBe('rest');
    expect(off.item?.workout).toBeNull();
    expect(off.next?.date).toBe('2026-12-04');
    expect(buildToday(plan, '2026-11-30').next?.date).toBe('2026-12-01');
  });

  it('shows the first workout before the phase starts', () => {
    const before = buildToday(plan, '2026-11-20');

    expect(before.next?.date).toBe('2026-11-23');
    expect(before.week[0]?.date).toBe('2026-11-23');
  });

  it('writes a workout with the week of the day it falls on', () => {
    const target = {
      sets: 4,
      reps_min: 5,
      reps_max: 5,
      seconds_min: null,
      seconds_max: null,
      rir_target: null,
    };
    const weekly: TodayPlan = {
      ...plan,
      workouts: [
        {
          ...workout('a', 'A'),
          exercises: [{ id: 'a-1', name: 'Barra', imageUrl: null, prescription: '', target }],
        },
        workout('b', 'B'),
      ],
      weekOverrides: [
        {
          program_workout_exercise_id: 'a-1',
          week_number: 3,
          sets: 2,
          reps_min: null,
          reps_max: null,
          seconds_min: null,
          seconds_max: null,
          rir_target: null,
        },
      ],
    };

    expect(workoutOn(weekly, 'a', '2026-11-30')?.exercises[0]?.prescription).toBe(
      '4 séries de 5 reps',
    );
    expect(workoutOn(weekly, 'a', '2026-12-07')?.exercises[0]?.prescription).toBe(
      '2 séries de 5 reps',
    );

    // A day in week 3 asks for A with the numbers that week changed.
    const week3 = buildToday(weekly, '2026-12-07');
    expect(week3.item?.workout?.exercises[0]?.prescription).toBe('2 séries de 5 reps');
    expect(week3.weekWorkouts.find((entry) => entry.id === 'a')?.upcoming).toBe('2026-12-07');
  });

  it('writes the rest of the week the date falls in', () => {
    const target = {
      sets: 3,
      reps_min: 8,
      reps_max: 8,
      seconds_min: null,
      seconds_max: null,
      rir_target: null,
      rest_seconds: 90,
    };
    const weekly: TodayPlan = {
      ...plan,
      workouts: [
        {
          ...workout('a', 'A'),
          exercises: [{ id: 'a-1', name: 'Barra', imageUrl: null, prescription: '', target }],
        },
        workout('b', 'B'),
      ],
      weekOverrides: [
        {
          program_workout_exercise_id: 'a-1',
          week_number: 3,
          sets: null,
          reps_min: null,
          reps_max: null,
          seconds_min: null,
          seconds_max: null,
          rir_target: null,
          rest_seconds: 150,
        },
      ],
    };

    expect(workoutOn(weekly, 'a', '2026-11-30')?.exercises[0]?.restSeconds).toBe(90);
    expect(workoutOn(weekly, 'a', '2026-12-07')?.exercises[0]?.restSeconds).toBe(150);
  });

  it('leaves the rest unknown on a plan saved before rests were kept', () => {
    const target = {
      sets: 3,
      reps_min: 8,
      reps_max: 8,
      seconds_min: null,
      seconds_max: null,
      rir_target: null,
    };
    const saved: TodayPlan = {
      ...plan,
      workouts: [
        {
          ...workout('a', 'A'),
          exercises: [{ id: 'a-1', name: 'Barra', imageUrl: null, prescription: '', target }],
        },
        workout('b', 'B'),
      ],
    };

    expect(workoutOn(saved, 'a', '2026-11-30')?.exercises[0]?.restSeconds).toBeUndefined();
  });

  it('keeps the written prescription of a plan saved before targets were kept', () => {
    expect(workoutOn(plan, 'a', '2026-12-07')?.exercises[0]?.prescription).toBe(
      '5 séries de 3 reps',
    );
  });

  describe('with the rhythm', () => {
    const trained = (localDate: string, workoutId: string) => ({
      id: `s-${localDate}`,
      programId: 'p',
      localDate,
      workoutId,
    });

    const queued: TodayPlan = {
      ...plan,
      programs: [{ ...plan.programs[0], queue_from: '2026-11-30' }],
      doneDates: [{ programId: 'p', localDate: '2026-11-30' }],
      finished: [trained('2026-11-30', 'a')],
      skips: [],
    };

    it('asks for the workout after the last one marked', () => {
      const tuesday = buildToday(queued, '2026-12-01');

      expect(tuesday.item?.workout?.code).toBe('B');
      expect(tuesday.item?.workout?.occurrence).toEqual({ date: '2026-12-01', weekNumber: 2 });
    });

    it('takes a day that passed with nothing marked as a day off', () => {
      const wednesday = buildToday(queued, '2026-12-02');

      expect(wednesday.week.find((day) => day.date === '2026-12-01')?.kind).toBe('rest');
      // The count started over, so the day asks for the workout that was next.
      expect(wednesday.item?.workout?.code).toBe('B');
    });

    it('carries the order on from a workout marked out of order', () => {
      const monday = buildToday(
        { ...queued, finished: [trained('2026-11-30', 'b')] },
        '2026-12-01',
      );

      expect(monday.item?.workout?.code).toBe('A');
    });

    it('leads the strip with the workout the sequence is on', () => {
      const tuesday = buildToday(queued, '2026-12-01');

      expect(tuesday.weekWorkouts.map((row) => row.code)).toEqual(['B', 'A']);
      expect(tuesday.weekWorkouts[0].upcoming).toBe('2026-12-01');
    });

    it('sends the workout just marked to the back of the strip', () => {
      const trainedToday = buildToday(
        {
          ...queued,
          doneDates: [
            { programId: 'p', localDate: '2026-11-30' },
            { programId: 'p', localDate: '2026-12-01' },
          ],
          finished: [trained('2026-11-30', 'a'), trained('2026-12-01', 'b')],
        },
        '2026-12-01',
      );

      // B went in today, so A leads and nothing is asked of today any more.
      expect(trainedToday.weekWorkouts.map((row) => row.code)).toEqual(['A', 'B']);
      expect(trainedToday.weekWorkouts.every((row) => row.upcoming !== '2026-12-01')).toBe(true);
    });

    it('lists the days the reminders ring on, today left out once trained', () => {
      const monday = buildToday(queued, '2026-11-30');

      expect(monday.workoutDates.slice(0, 2)).toEqual(['2026-12-01', '2026-12-02']);
    });
  });
});
