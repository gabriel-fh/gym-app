import { z } from 'zod';

import type { LocalDate } from '@/lib/local-date';

export type ReportUnit = 'reps' | 'seconds' | 'kg';

export type ReportItem = {
  key: string;
  label: string;
  unit: string;
  initial: number | null;
  final: number | null;
};

export type ReportRecord = {
  name: string;
  unit: ReportUnit;
  best: number;
};

/**
 * The phase as numbers, written once when it closes. It is the thing the coach reads
 * later, so it is computed here and stored: a report that recalculates every time it
 * is opened would change after the fact, and a verdict on a phase cannot move.
 */
export type PhaseReport = {
  version: 1;
  phase: {
    number: number;
    name: string;
    startsOn: LocalDate;
    endsOn: LocalDate;
    weeks: number;
  };
  workouts: {
    /** Done on the day the plan put them on. */
    done: number;
    planned: number;
    /** Done on a later day, from the queue. Absent from reports written before it. */
    recovered?: number;
    /** Still in the queue when the phase closed. Absent from reports written before it. */
    owed?: number;
  };
  /** Week by week, in the order of the phase. */
  weekly: { number: number; done: number; planned: number }[];
  volume: { sets: number; reps: number; seconds: number };
  records: ReportRecord[];
  assessment: ReportItem[];
  weight: { first: number; last: number } | null;
  /** How many problems were logged, by kind. */
  issues: Record<string, number>;
  comments: string | null;
  closedOn: LocalDate;
};

type Input = {
  phase: PhaseReport['phase'];
  weekly: PhaseReport['weekly'];
  /** What the queue says at the close. */
  queue?: { recovered: number; owed: number };
  sets: readonly { reps: number | null; seconds: number | null }[];
  records: readonly ReportRecord[];
  assessment: readonly ReportItem[];
  weights: readonly number[];
  issues: readonly { type: string }[];
  comments: string | null;
  closedOn: LocalDate;
};

export function buildReport(input: Input): PhaseReport {
  const volume = input.sets.reduce<PhaseReport['volume']>(
    (total, set) => ({
      sets: total.sets + 1,
      reps: total.reps + (set.reps ?? 0),
      seconds: total.seconds + (set.seconds ?? 0),
    }),
    { sets: 0, reps: 0, seconds: 0 },
  );

  const issues: Record<string, number> = {};

  for (const issue of input.issues) {
    issues[issue.type] = (issues[issue.type] ?? 0) + 1;
  }

  return {
    version: 1,
    phase: input.phase,
    workouts: {
      done: input.weekly.reduce((total, week) => total + week.done, 0),
      planned: input.weekly.reduce((total, week) => total + week.planned, 0),
      ...(input.queue ? { recovered: input.queue.recovered, owed: input.queue.owed } : {}),
    },
    weekly: [...input.weekly],
    volume,
    records: [...input.records].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    assessment: [...input.assessment],
    weight:
      input.weights.length > 0
        ? { first: input.weights[0], last: input.weights[input.weights.length - 1] }
        : null,
    issues,
    comments: input.comments?.trim() ? input.comments.trim() : null,
    closedOn: input.closedOn,
  };
}

/** What the phase moved in an item, when both ends of it were measured. */
export function deltaOf(item: ReportItem): number | null {
  return item.initial === null || item.final === null ? null : item.final - item.initial;
}

/** Workouts done over workouts owed, as a fraction. */
export function adherenceOf(report: PhaseReport): number {
  return report.workouts.planned === 0
    ? 0
    : Math.min(1, report.workouts.done / report.workouts.planned);
}

const unitSchema = z.enum(['reps', 'seconds', 'kg']);

const reportSchema = z.object({
  version: z.literal(1),
  phase: z.object({
    number: z.number(),
    name: z.string(),
    startsOn: z.string(),
    endsOn: z.string(),
    weeks: z.number(),
  }),
  workouts: z.object({
    done: z.number(),
    planned: z.number(),
    recovered: z.number().optional(),
    owed: z.number().optional(),
  }),
  weekly: z.array(z.object({ number: z.number(), done: z.number(), planned: z.number() })),
  volume: z.object({ sets: z.number(), reps: z.number(), seconds: z.number() }),
  records: z.array(z.object({ name: z.string(), unit: unitSchema, best: z.number() })),
  assessment: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      unit: z.string(),
      initial: z.number().nullable(),
      final: z.number().nullable(),
    }),
  ),
  weight: z.object({ first: z.number(), last: z.number() }).nullable(),
  issues: z.record(z.string(), z.number()),
  comments: z.string().nullable(),
  closedOn: z.string(),
});

/** A report read back from the database, which is a boundary like any other. */
export function parseReport(value: unknown): PhaseReport | null {
  const parsed = reportSchema.safeParse(value);

  return parsed.success ? (parsed.data as PhaseReport) : null;
}
