import { clearQueue, markFailed, readQueue, setQueueOwner } from '@/lib/sync-queue';

import { pendingSessions, withPending } from './pending';
import { logPastWorkout } from './persist';
import { assessmentOn, withPendingSession } from './use-day';
import { withPendingDays } from './use-month';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-crypto', () => {
  let next = 0;
  return { randomUUID: () => `id-${(next += 1)}` };
});

beforeEach(() => {
  clearQueue();
  setQueueOwner('me');
});

const past = { userId: 'me', programId: 'p', programWorkoutId: 'a', date: '2026-11-25' };

describe('logPastWorkout', () => {
  it('marks a day once, however many times it is tapped before it is sent', () => {
    const first = logPastWorkout(past);
    const second = logPastWorkout(past);

    expect(second).toBe(first);
    expect(readQueue().filter((operation) => operation.table === 'sessions')).toHaveLength(1);
  });

  it('marks another day on its own', () => {
    logPastWorkout(past);
    logPastWorkout({ ...past, date: '2026-11-26' });

    expect(readQueue()).toHaveLength(2);
  });
});

describe('pendingSessions', () => {
  it('reads the sessions still on the phone within the dates', () => {
    const id = logPastWorkout(past);

    expect(pendingSessions('2026-11-23', '2026-11-29')).toEqual([
      expect.objectContaining({ id, local_date: '2026-11-25', status: 'completed' }),
    ]);
    expect(pendingSessions('2026-11-26', '2026-11-29')).toEqual([]);
  });

  it('leaves out a row the server refused for good', () => {
    const id = logPastWorkout(past);
    const [operation] = readQueue();
    markFailed([
      {
        table: 'sessions',
        rowId: id,
        revision: operation.revision,
        owner: operation.owner,
        message: 'no',
        code: '23514',
      },
    ]);

    expect(pendingSessions('2026-11-23', '2026-11-29')).toEqual([]);
  });

  it('prefers the phone copy of a row the server also has', () => {
    const merged = withPending(
      [
        { id: 'a', status: 'in_progress' },
        { id: 'b', status: 'completed' },
      ],
      [{ id: 'a', status: 'completed' }],
    );

    expect(merged).toEqual([
      { id: 'b', status: 'completed' },
      { id: 'a', status: 'completed' },
    ]);
  });
});

describe('assessmentOn', () => {
  const assessments = [
    { kind: 'initial' as const, due_on: '2026-11-23' },
    { kind: 'final' as const, due_on: '2026-12-18' },
  ];

  it('reads the one due that day', () => {
    expect(assessmentOn('2026-12-18', 'workout', null, assessments)).toBe('final');
  });

  it('finds the assessment an exception moved off its date', () => {
    expect(assessmentOn('2026-12-20', 'assessment', null, assessments)).toBe('final');
    expect(assessmentOn('2026-11-24', 'assessment', null, assessments)).toBe('initial');
  });

  it('takes the assessment the exception names, wherever its date falls', () => {
    expect(assessmentOn('2026-11-25', 'assessment', 'final', assessments)).toBe('final');
  });

  it('finds none on an ordinary day', () => {
    expect(assessmentOn('2026-12-01', 'workout', null, assessments)).toBeNull();
  });
});

describe('the calendar with the phone on top', () => {
  const day = (date: string, outcome: 'missed' | 'planned' | 'done') => ({
    date,
    inMonth: true,
    outcome,
    isToday: false,
    kind: 'workout' as const,
    code: 'A',
    title: null,
  });

  it('shows a day marked on the phone as done before it is sent', () => {
    logPastWorkout(past);

    const days = withPendingDays(
      [day('2026-11-24', 'missed'), day('2026-11-25', 'missed')],
      '2026-12-01',
    );

    expect(days.map((entry) => entry.outcome)).toEqual(['missed', 'done']);
  });

  it('gives the sheet the session marked on the phone, so it cannot be marked twice', () => {
    const id = logPastWorkout(past);
    const sheet = withPendingSession({
      date: '2026-11-25',
      programId: 'p',
      kind: 'workout',
      title: null,
      notes: null,
      workout: null,
      assessmentKind: null,
      weightKg: null,
      weightVersion: null,
      habits: [],
      session: null,
    });

    expect(sheet.session).toMatchObject({ id, status: 'completed' });
  });
});

describe('the sheet and the month choose the same session', () => {
  it('lets a finished session on the phone speak over an open one on the server', () => {
    const id = logPastWorkout(past);
    const sheet = withPendingSession({
      date: '2026-11-25',
      programId: 'p',
      kind: 'workout',
      title: null,
      notes: null,
      workout: null,
      assessmentKind: null,
      weightKg: null,
      weightVersion: null,
      habits: [],
      session: {
        id: 'open',
        status: 'in_progress',
        setsDone: 3,
        minutes: null,
        effort: null,
        notes: null,
      },
    });

    expect(sheet.session).toMatchObject({ id, setsDone: 0, minutes: 0 });
  });

  it('keeps the server session when both are finished and it started later', () => {
    logPastWorkout(past);
    const later = {
      id: 'later',
      status: 'completed' as const,
      startedAt: '2026-11-25T18:00:00.000Z',
      setsDone: 12,
      minutes: 50,
      effort: null,
      notes: null,
    };

    const sheet = withPendingSession({
      date: '2026-11-25',
      programId: 'p',
      kind: 'workout',
      title: null,
      notes: null,
      workout: null,
      assessmentKind: null,
      weightKg: null,
      weightVersion: null,
      habits: [],
      session: later,
    });

    expect(sheet.session).toEqual(later);
  });
});
