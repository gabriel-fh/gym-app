import { z } from 'zod';

/**
 * A problem during the workout: pain, a movement that would not go, a bar that was
 * taken. It is the one thing here that is health data, so it is written to the user's
 * own row and nowhere else: never to an error reporter, never to a log.
 */

export const issueTypeSchema = z.enum(['pain', 'difficulty', 'equipment', 'other']);

export type IssueType = z.infer<typeof issueTypeSchema>;

export const bodyAreaSchema = z.enum([
  'shoulder',
  'elbow',
  'wrist',
  'hand',
  'neck',
  'upper_back',
  'lower_back',
  'hip',
  'knee',
  'ankle',
  'other',
]);

export type BodyArea = z.infer<typeof bodyAreaSchema>;

export const issueSchema = z.object({
  type: issueTypeSchema,
  bodyArea: bodyAreaSchema.nullable().default(null),
  intensity: z.number().int().min(0).max(10).nullable().default(null),
  text: z.string().max(1000).nullable().default(null),
});

export type IssueInput = z.infer<typeof issueSchema>;

/**
 * From here up the sheet says something. It is one sentence, it names what to do now,
 * and it does not diagnose: the app is not a clinic and an alarmed app gets closed.
 */
export const CALM_INTENSITY = 5;

/** Only pain has a place on the body and a number. The rest is a sentence. */
export function wantsBodyArea(type: IssueType): boolean {
  return type === 'pain';
}

export function needsCalmWord(input: Pick<IssueInput, 'type' | 'intensity'>): boolean {
  return input.type === 'pain' && input.intensity !== null && input.intensity >= CALM_INTENSITY;
}
