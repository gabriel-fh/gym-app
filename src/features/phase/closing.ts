import { entryOn } from '@/features/phase/schedule';
import { tallyOf } from '@/features/phase/tally';
import { buildWeeks, recordsOf, type SetReading } from '@/features/progress/model';
import { localDateToday, type LocalDate } from '@/lib/local-date';
import { chunks, readAll } from '@/lib/paged';
import { supabase } from '@/lib/supabase';
import { useSync } from '@/lib/sync';
import { ownQueue, readQueue, type SyncOperation } from '@/lib/sync-queue';

import { buildReport, parseReport, type PhaseReport, type ReportItem } from './report';

type Phase = {
  id: string;
  number: number;
  name: string;
  startsOn: string;
  endsOn: string;
  weeks: number;
};

/**
 * Why a phase did not close. Each one is something I can act on: wait for the rows still
 * on the phone, try again once the data stops moving, or check the connection.
 */
export type ClosingFailure = 'pending' | 'refused' | 'changed' | 'read' | 'server';

export class ClosingError extends Error {
  constructor(
    readonly reason: ClosingFailure,
    message: string,
  ) {
    super(message);
    this.name = 'ClosingError';
  }
}

/** How long the closing waits for the phone to send what the report needs. */
const SEND_WAIT_MS = 20_000;
/** A report that went stale between the reads and the close is written again this often. */
const ATTEMPTS = 3;
/** What PostgREST answers for a function the database does not have. */
const MISSING_FUNCTION = 'PGRST202';

const within = (phase: Phase, value: unknown) =>
  typeof value === 'string' && value >= phase.startsOn && value <= phase.endsOn;

/**
 * A row on the phone that the report of this phase reads. A set or a movement is counted
 * whatever its session, since a set does not carry its phase: waiting for one from
 * another phase costs a few seconds, leaving one of this phase out costs the report.
 */
export function feedsReport(operation: SyncOperation, phase: Phase): boolean {
  const { payload } = operation;

  switch (operation.table) {
    case 'sessions':
      return payload.program_id === phase.id || within(phase, payload.local_date);
    case 'session_exercises':
    case 'set_logs':
      return true;
    case 'assessment_results':
      return payload.program_id === phase.id;
    case 'body_metrics':
    case 'issues':
      return within(phase, payload.local_date);
    // A skip, or its undo, changes what the phase still owes.
    case 'day_changes':
      return payload.program_id === phase.id;
    default:
      return false;
  }
}

/** Rows of this phase still waiting to be sent. A refused one will never land, so it does not wait. */
export function unsentFor(phase: Phase, queue: readonly SyncOperation[] = readQueue()) {
  return ownQueue(queue).filter((operation) => !operation.failed && feedsReport(operation, phase));
}

/** Where the server keeps a refused row's movement and session, once those left the phone. */
export type Placement = {
  movements: ReadonlyMap<string, string>;
  sessions: ReadonlyMap<string, { program_id: string | null; local_date: string }>;
};

const NOWHERE: Placement = { movements: new Map(), sessions: new Map() };

/**
 * Rows the server refused for good that belong to this phase. They will never land, so a
 * report written now would leave them out for good: the closing stops and says so. A
 * refused set is placed through its movement and session, read from the phone when they
 * are still there and from the server when they were sent first, which is the usual
 * order. An old phase's refused set does not hold up every closing after it.
 */
export function refusedFor(
  phase: Phase,
  queue: readonly SyncOperation[] = readQueue(),
  placed: Placement = NOWHERE,
) {
  const mine = ownQueue(queue);
  const find = (table: SyncOperation['table'], rowId: unknown) =>
    mine.find((operation) => operation.table === table && operation.rowId === rowId);

  const sessionAt = (sessionId: unknown) => {
    const queued = find('sessions', sessionId);
    if (queued) {
      return feedsReport(queued, phase);
    }

    const stored = typeof sessionId === 'string' ? placed.sessions.get(sessionId) : undefined;
    return stored ? stored.program_id === phase.id || within(phase, stored.local_date) : false;
  };

  const movementAt = (movementId: unknown) => {
    const queued = find('session_exercises', movementId);
    if (queued) {
      return sessionAt(queued.payload.session_id);
    }

    const session = typeof movementId === 'string' ? placed.movements.get(movementId) : undefined;
    return session ? sessionAt(session) : false;
  };

  return mine.filter((operation) => {
    if (!operation.failed || !feedsReport(operation, phase)) {
      return false;
    }

    if (operation.table === 'set_logs') {
      return movementAt(operation.payload.session_exercise_id);
    }

    if (operation.table === 'session_exercises') {
      return sessionAt(operation.payload.session_id);
    }

    return true;
  });
}

/** Reads from the server the movements and sessions that refused rows hang off. */
async function placeRefused(queue: readonly SyncOperation[] = readQueue()): Promise<Placement> {
  const refused = ownQueue(queue).filter((operation) => operation.failed);
  const queued = (table: SyncOperation['table']) =>
    new Set(
      ownQueue(queue)
        .filter((operation) => operation.table === table)
        .map((operation) => operation.rowId),
    );
  const queuedMovements = queued('session_exercises');
  const queuedSessions = queued('sessions');

  const movementIds = [
    ...new Set(
      refused
        .filter((operation) => operation.table === 'set_logs')
        .map((operation) => operation.payload.session_exercise_id)
        .filter((id): id is string => typeof id === 'string' && !queuedMovements.has(id)),
    ),
  ];

  const movements = new Map<string, string>();
  for (const ids of chunks(movementIds)) {
    const { data, error } = await supabase
      .from('session_exercises')
      .select('id, session_id')
      .in('id', ids);
    fail(error);
    for (const row of data ?? []) {
      movements.set(row.id, row.session_id);
    }
  }

  const sessionIds = [
    ...new Set(
      [
        ...movements.values(),
        ...refused
          .filter((operation) => operation.table === 'session_exercises')
          .map((operation) => operation.payload.session_id),
        ...ownQueue(queue)
          .filter((operation) => operation.table === 'session_exercises')
          .map((operation) => operation.payload.session_id),
      ].filter((id): id is string => typeof id === 'string' && !queuedSessions.has(id)),
    ),
  ];

  const sessions = new Map<string, { program_id: string | null; local_date: string }>();
  for (const ids of chunks(sessionIds)) {
    const { data, error } = await supabase
      .from('sessions')
      .select('id, program_id, local_date')
      .in('id', ids);
    fail(error);
    for (const row of data ?? []) {
      sessions.set(row.id, { program_id: row.program_id, local_date: row.local_date });
    }
  }

  return { movements, sessions };
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Sends what the report needs and waits for it to land. A report written while the
 * final assessment is still on the phone would be stored without it, for good.
 */
async function sendFirst(phase: Phase): Promise<void> {
  const deadline = Date.now() + SEND_WAIT_MS;

  while (unsentFor(phase).length > 0) {
    const left = deadline - Date.now();

    if (left <= 0) {
      throw new ClosingError('pending', 'rows of the phase are still on the phone');
    }

    if (useSync.getState().flushing) {
      await pause(Math.min(400, left));
    } else {
      // A send that hangs does not hold the closing past its wait: the race ends at the
      // deadline and the loop says what is still on the phone.
      await Promise.race([useSync.getState().flush(), pause(left)]);
      if (unsentFor(phase).length > 0) {
        await pause(Math.min(400, Math.max(0, deadline - Date.now())));
      }
    }
  }

  const queue = readQueue();
  if (ownQueue(queue).some((operation) => operation.failed)) {
    if (refusedFor(phase, queue, await placeRefused(queue)).length > 0) {
      throw new ClosingError('refused', 'the server refused rows of the phase');
    }
  }
}

function fail(error: { message: string } | null): void {
  if (error) {
    throw new ClosingError('read', error.message);
  }
}

/** Everything the report says, read from the server. Any read that fails fails the report. */
async function writeReport(phase: Phase, comments: string): Promise<PhaseReport> {
  const [weekly, overrides, sessions, body, issues, items, results, program, skips] =
    await Promise.all([
      supabase
        .from('program_schedule')
        .select('weekday, kind, title, notes, program_workout_id')
        .eq('program_id', phase.id),
      supabase
        .from('program_schedule_overrides')
        .select('on_date, kind, title, notes, program_workout_id')
        .eq('program_id', phase.id),
      readAll((from, to) =>
        supabase
          .from('sessions')
          .select('id, local_date, program_workout_id, occurrence_date')
          .eq('program_id', phase.id)
          .in('status', ['completed', 'partial'])
          .order('id', { ascending: true })
          .range(from, to),
      ),
      readAll((from, to) =>
        supabase
          .from('body_metrics')
          .select('id, weight_kg, local_date')
          .gte('local_date', phase.startsOn)
          .lte('local_date', phase.endsOn)
          .order('local_date', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to),
      ),
      readAll((from, to) =>
        supabase
          .from('issues')
          .select('id, type, local_date')
          .gte('local_date', phase.startsOn)
          .lte('local_date', phase.endsOn)
          .order('id', { ascending: true })
          .range(from, to),
      ),
      supabase
        .from('program_assessment_items')
        .select('key, label, unit, position')
        .eq('program_id', phase.id)
        .order('position', { ascending: true }),
      supabase
        .from('assessment_results')
        .select('kind, item_key, value')
        .eq('program_id', phase.id),
      supabase.from('programs').select('queue_from').eq('id', phase.id).single(),
      readAll((from, to) =>
        supabase
          .from('day_changes')
          .select('id, local_date')
          .eq('program_id', phase.id)
          .eq('kind', 'skipped')
          .is('cancelled_at', null)
          .order('id', { ascending: true })
          .range(from, to),
      ),
    ]).catch((error: unknown) => {
      throw error instanceof ClosingError
        ? error
        : new ClosingError('read', error instanceof Error ? error.message : String(error));
    });

  fail(weekly.error);
  fail(overrides.error);
  fail(items.error);
  fail(results.error);
  fail(program.error);

  const dateOf = new Map(sessions.map((row) => [row.id, row.local_date]));
  const exercises: { id: string; session_id: string; exercise_id: string; name: string }[] = [];

  for (const ids of chunks(sessions.map((row) => row.id))) {
    const rows = await readAll((from, to) =>
      supabase
        .from('session_exercises')
        .select('id, session_id, exercise_id, exercises(name)')
        .in('session_id', ids)
        .order('id', { ascending: true })
        .range(from, to),
    ).catch((error: Error) => {
      throw new ClosingError('read', error.message);
    });

    exercises.push(
      ...rows.map((row) => ({
        id: row.id,
        session_id: row.session_id,
        exercise_id: row.exercise_id,
        name: row.exercises?.name ?? '',
      })),
    );
  }

  const byId = new Map(exercises.map((row) => [row.id, row]));
  const sets: SetReading[] = [];

  for (const ids of chunks(exercises.map((row) => row.id))) {
    const logs = await readAll((from, to) =>
      supabase
        .from('set_logs')
        .select('id, session_exercise_id, reps, seconds, added_load_kg')
        .in('session_exercise_id', ids)
        .is('deleted_at', null)
        .order('id', { ascending: true })
        .range(from, to),
    ).catch((error: Error) => {
      throw new ClosingError('read', error.message);
    });

    for (const log of logs) {
      const exercise = byId.get(log.session_exercise_id);

      if (exercise) {
        sets.push({
          exerciseId: exercise.exercise_id,
          name: exercise.name,
          reps: log.reps,
          seconds: log.seconds,
          addedLoadKg: log.added_load_kg === null ? null : Number(log.added_load_kg),
          at: dateOf.get(exercise.session_id) ?? phase.endsOn,
        });
      }
    }
  }

  const measured = new Map(
    (results.data ?? []).map((row) => [
      `${row.kind}:${row.item_key}`,
      row.value === null ? null : Number(row.value),
    ]),
  );

  const assessment: ReportItem[] = (items.data ?? []).map((item) => ({
    key: item.key,
    label: item.label,
    unit: item.unit,
    initial: measured.get(`initial:${item.key}`) ?? null,
    final: measured.get(`final:${item.key}`) ?? null,
  }));

  // The days the phase asked for, exceptions included, the same rule Hoje and the
  // calendar read: a workout moved to a rest day still counts where it was moved to.
  const owed = (date: LocalDate) =>
    entryOn(date, weekly.data ?? [], overrides.data ?? [])?.kind === 'workout';

  const closedOn = localDateToday();
  const tally = tallyOf({
    program: {
      id: phase.id,
      starts_on: phase.startsOn,
      ends_on: phase.endsOn,
      queue_from: program.data?.queue_from ?? null,
    },
    weekly: weekly.data ?? [],
    overrides: overrides.data ?? [],
    finished: sessions.map((row) => ({
      id: row.id,
      localDate: row.local_date,
      workoutId: row.program_workout_id,
      occurrenceDate: row.occurrence_date,
    })),
    skipped: skips.map((row) => row.local_date),
    today: closedOn,
  });

  const weeks = buildWeeks(
    { startsOn: phase.startsOn, endsOn: phase.endsOn, weeks: phase.weeks },
    owed,
    new Set(sessions.map((row) => row.local_date)),
    tally.outcome,
  );

  return buildReport({
    phase: {
      number: phase.number,
      name: phase.name,
      startsOn: phase.startsOn,
      endsOn: phase.endsOn,
      weeks: phase.weeks,
    },
    weekly: weeks.map((week) => ({
      number: week.number,
      done: week.done,
      planned: week.planned,
    })),
    queue: {
      recovered: weeks.reduce((total, week) => total + week.recovered, 0),
      owed: tally.queue.pending.length,
    },
    sets,
    records: recordsOf(sets).map((record) => ({
      name: record.name,
      unit: record.unit,
      best: record.best,
    })),
    assessment,
    weights: body.flatMap((row) => (row.weight_kg === null ? [] : [Number(row.weight_kg)])),
    issues: issues.map((row) => ({ type: row.type })),
    comments,
    closedOn,
  });
}

/**
 * Everything the phase amounted to, written as the report and stored with the phase,
 * which is then closed. The report is written against a version of the data the server
 * hands out first and checks again as it closes, so a set that lands in between makes
 * the report be written again instead of stored without it. Sending the same closing
 * twice returns the report the first one stored.
 */
export async function closePhase(phase: Phase, comments: string): Promise<PhaseReport> {
  await sendFirst(phase);

  for (let attempt = 1; ; attempt += 1) {
    const { data: version, error: versionError } = await supabase.rpc('phase_data_version', {
      program_id: phase.id,
    });

    // A server that does not have the versioned closing yet closes the way it always did,
    // still after the rows were sent and every read came back whole.
    const unversioned = versionError?.code === MISSING_FUNCTION;

    if (!unversioned && (versionError || typeof version !== 'string')) {
      throw new ClosingError('server', versionError?.message ?? 'no data version');
    }

    const report = await writeReport(phase, comments);

    const { data, error } = unversioned
      ? await supabase.rpc('close_phase', {
          program_id: phase.id,
          report,
          comments: report.comments ?? '',
        })
      : await supabase.rpc('close_phase', {
          program_id: phase.id,
          report,
          comments: report.comments ?? '',
          data_version: version as string,
        });

    if (error) {
      if (error.message.includes('phase data changed') && attempt < ATTEMPTS) {
        continue;
      }

      throw new ClosingError(
        error.message.includes('phase data changed') ? 'changed' : 'server',
        error.message,
      );
    }

    return parseReport(data?.report) ?? report;
  }
}
