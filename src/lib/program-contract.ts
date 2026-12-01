/**
 * The program contract: one JSON document describes a whole phase. It is the only
 * way a program enters the database, through the import_program function.
 * docs/program-contract.md is the human-readable manual for the same shape.
 */
import { z } from 'zod';

const slug = z
  .string()
  .min(1)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'slug uses lowercase words joined by hyphens');

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD');

const range = (max: number) =>
  z
    .tuple([z.number().int().min(0).max(max), z.number().int().min(0).max(max)])
    .refine(([low, high]) => high >= low, 'the second value cannot be smaller than the first');

export const trackingSchema = z.enum(['reps', 'time', 'max_reps', 'max_time']);
export const videoKindSchema = z.enum(['youtube', 'page', 'storage']);
export const mediaMatchSchema = z.enum(['exact', 'approx']);
export const dayKindSchema = z.enum(['workout', 'active_recovery', 'rest', 'assessment']);
export const assessmentKindSchema = z.enum(['initial', 'final']);
export const programSourceSchema = z.enum(['seed', 'chat', 'ai_review']);

export const exerciseSchema = z.object({
  slug,
  name: z.string().min(1),
  description: z.string().nullish(),
  muscle_group: z.string().nullish(),
  tracking: trackingSchema.default('reps'),
  per_side: z.boolean().default(false),
  equipment: z.array(z.string()).default([]),
  cues: z.array(z.string()).default([]),
  video_url: z.string().url().nullish(),
  video_kind: videoKindSchema.nullish(),
  media_ref: z.string().nullish(),
  media_match: mediaMatchSchema.nullish(),
});

/** What a week changes about one exercise. Every field is optional on purpose. */
export const prescriptionOverrideSchema = z.object({
  sets: z.number().int().min(1).max(12).optional(),
  reps: range(1000).optional(),
  seconds: range(7200).optional(),
  rest_seconds: z.number().int().min(0).max(600).optional(),
  rir_target: z.number().int().min(0).max(10).optional(),
  tempo: z.string().optional(),
  notes: z.string().optional(),
  label: z.string().optional(),
});

export const workoutExerciseSchema = z.object({
  exercise: slug,
  sets: z.number().int().min(1).max(12).optional(),
  reps: range(1000).optional(),
  seconds: range(7200).optional(),
  rest_seconds: z.number().int().min(0).max(600).optional(),
  rir_target: z.number().int().min(0).max(10).optional(),
  tempo: z.string().optional(),
  notes: z.string().optional(),
  weeks: z.record(z.string().regex(/^\d+$/), prescriptionOverrideSchema).optional(),
});

/** A warmup step is either a free line or a reference to a catalog exercise. */
export const warmupStepSchema = z.union([
  z.string().min(1),
  z.object({ exercise: slug, text: z.string().min(1) }),
]);

export const workoutSchema = z.object({
  code: z.string().regex(/^[A-Z]$/, 'a workout code is a single capital letter'),
  name: z.string().min(1),
  focus: z.array(z.string()).default([]),
  estimated_minutes: z.number().int().min(1).max(300).optional(),
  warmup: z.array(warmupStepSchema).default([]),
  exercises: z.array(workoutExerciseSchema).min(1),
});

export const scheduleEntrySchema = z.object({
  weekday: z.number().int().min(1).max(7),
  kind: dayKindSchema,
  workout: z
    .string()
    .regex(/^[A-Z]$/)
    .optional(),
  title: z.string().optional(),
  notes: z.string().optional(),
});

export const scheduleOverrideSchema = z.object({
  date: isoDate,
  kind: dayKindSchema,
  workout: z
    .string()
    .regex(/^[A-Z]$/)
    .optional(),
  assessment: assessmentKindSchema.optional(),
  title: z.string().optional(),
  notes: z.string().optional(),
});

export const assessmentItemSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  unit: z.string().min(1),
  exercise: slug.optional(),
  rest_after_seconds: z.number().int().min(0).max(1800).optional(),
});

export const assessmentSchema = z.object({
  initial: z.object({ due_on: isoDate, notes: z.string().optional() }).optional(),
  final: z.object({ due_on: isoDate, notes: z.string().optional() }).optional(),
  rules: z.string().optional(),
  items: z.array(assessmentItemSchema).default([]),
});

export const habitSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  times_per_day: range(24).optional(),
  minutes: z.number().int().min(1).max(240).optional(),
  video_url: z.string().url().nullish(),
  video_kind: videoKindSchema.nullish(),
});

export const programHeaderSchema = z.object({
  phase_number: z.number().int().min(1),
  name: z.string().min(1),
  source: programSourceSchema.default('chat'),
  goal: z.string().optional(),
  goals: z.record(z.string(), z.unknown()).default({}),
  coach_notes: z.string().optional(),
  starts_on: isoDate,
  ends_on: isoDate,
  weeks: z.number().int().min(1).max(52),
});

export const programContractSchema = z
  .object({
    contract_version: z.literal(1),
    program: programHeaderSchema,
    exercises: z.array(exerciseSchema).min(1),
    workouts: z.array(workoutSchema).min(1),
    schedule: z.object({
      weekly: z.array(scheduleEntrySchema).default([]),
      overrides: z.array(scheduleOverrideSchema).default([]),
    }),
    assessment: assessmentSchema.optional(),
    habits: z.array(habitSchema).default([]),
  })
  .superRefine((contract, ctx) => {
    if (contract.program.ends_on < contract.program.starts_on) {
      ctx.addIssue({
        code: 'custom',
        path: ['program', 'ends_on'],
        message: 'the phase cannot end before it starts',
      });
    }

    const slugs = new Set(contract.exercises.map((exercise) => exercise.slug));
    const codes = new Set(contract.workouts.map((workout) => workout.code));

    if (slugs.size !== contract.exercises.length) {
      ctx.addIssue({ code: 'custom', path: ['exercises'], message: 'duplicate exercise slug' });
    }

    if (codes.size !== contract.workouts.length) {
      ctx.addIssue({ code: 'custom', path: ['workouts'], message: 'duplicate workout code' });
    }

    contract.workouts.forEach((workout, workoutIndex) => {
      workout.warmup.forEach((step, stepIndex) => {
        if (typeof step !== 'string' && !slugs.has(step.exercise)) {
          ctx.addIssue({
            code: 'custom',
            path: ['workouts', workoutIndex, 'warmup', stepIndex, 'exercise'],
            message: `unknown exercise ${step.exercise}`,
          });
        }
      });

      workout.exercises.forEach((entry, entryIndex) => {
        if (!slugs.has(entry.exercise)) {
          ctx.addIssue({
            code: 'custom',
            path: ['workouts', workoutIndex, 'exercises', entryIndex, 'exercise'],
            message: `unknown exercise ${entry.exercise}`,
          });
        }

        Object.keys(entry.weeks ?? {}).forEach((week) => {
          if (Number(week) > contract.program.weeks) {
            ctx.addIssue({
              code: 'custom',
              path: ['workouts', workoutIndex, 'exercises', entryIndex, 'weeks', week],
              message: `week ${week} is beyond the ${contract.program.weeks} weeks of the phase`,
            });
          }
        });
      });
    });

    const requireWorkout = (
      entry: { kind: string; workout?: string },
      path: (string | number)[],
    ) => {
      if (entry.kind === 'workout' && (!entry.workout || !codes.has(entry.workout))) {
        ctx.addIssue({
          code: 'custom',
          path,
          message: `a workout day must point at a workout of this phase`,
        });
      }

      if (entry.kind !== 'workout' && entry.workout) {
        ctx.addIssue({
          code: 'custom',
          path,
          message: 'only a workout day can name a workout',
        });
      }
    };

    contract.schedule.weekly.forEach((entry, index) => {
      requireWorkout(entry, ['schedule', 'weekly', index]);
    });

    contract.schedule.overrides.forEach((entry, index) => {
      requireWorkout(entry, ['schedule', 'overrides', index]);

      if ((entry.kind === 'assessment') !== Boolean(entry.assessment)) {
        ctx.addIssue({
          code: 'custom',
          path: ['schedule', 'overrides', index, 'assessment'],
          message: 'an assessment day names which assessment, and only an assessment day does',
        });
      }
    });

    const weekdays = contract.schedule.weekly.map((entry) => entry.weekday);
    if (new Set(weekdays).size !== weekdays.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['schedule', 'weekly'],
        message: 'two entries claim the same weekday',
      });
    }

    const { starts_on: start, ends_on: end } = contract.program;
    const inPhase = (date: string) => date >= start && date <= end;

    contract.schedule.overrides.forEach((entry, index) => {
      if (!inPhase(entry.date)) {
        ctx.addIssue({
          code: 'custom',
          path: ['schedule', 'overrides', index, 'date'],
          message: `${entry.date} is outside the phase`,
        });
      }

      if (entry.assessment && !contract.assessment?.[entry.assessment]) {
        ctx.addIssue({
          code: 'custom',
          path: ['schedule', 'overrides', index, 'assessment'],
          message: `the ${entry.assessment} assessment is not described`,
        });
      }
    });

    // An assessment day with nothing to measure opens an empty screen, weekly or not.
    [...contract.schedule.weekly, ...contract.schedule.overrides].forEach((entry) => {
      if (entry.kind === 'assessment' && !contract.assessment?.items.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['assessment', 'items'],
          message: 'an assessment day is scheduled but the assessment has no items',
        });
      }
    });

    (['initial', 'final'] as const).forEach((kind) => {
      const due = contract.assessment?.[kind]?.due_on;
      if (due && !inPhase(due)) {
        ctx.addIssue({
          code: 'custom',
          path: ['assessment', kind, 'due_on'],
          message: `${due} is outside the phase`,
        });
      }
    });

    // A workout no day points at never reaches the screen: almost always a typo in the
    // schedule, which would leave the day it meant without a workout.
    const scheduled = new Set(
      [...contract.schedule.weekly, ...contract.schedule.overrides]
        .map((entry) => entry.workout)
        .filter(Boolean),
    );
    contract.workouts.forEach((workout, index) => {
      if (!scheduled.has(workout.code)) {
        ctx.addIssue({
          code: 'custom',
          path: ['workouts', index, 'code'],
          message: `workout ${workout.code} is on no day of the schedule`,
        });
      }
    });

    const itemKeys = (contract.assessment?.items ?? []).map((item) => item.key);
    if (new Set(itemKeys).size !== itemKeys.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['assessment', 'items'],
        message: 'duplicate assessment item key',
      });
    }

    (contract.assessment?.items ?? []).forEach((item, index) => {
      if (item.exercise && !slugs.has(item.exercise)) {
        ctx.addIssue({
          code: 'custom',
          path: ['assessment', 'items', index, 'exercise'],
          message: `unknown exercise ${item.exercise}`,
        });
      }
    });
  });

export type ProgramContract = z.infer<typeof programContractSchema>;
export type ContractExercise = z.infer<typeof exerciseSchema>;
export type ContractWorkout = z.infer<typeof workoutSchema>;
