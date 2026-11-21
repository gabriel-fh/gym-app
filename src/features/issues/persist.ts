import { randomUUID } from 'expo-crypto';

import { enqueue } from '@/lib/sync-queue';

import type { IssueInput } from './model';

/** Where the problem happened, so the phase report can read it in context. */
export type IssueContext = {
  userId: string;
  programId: string | null;
  sessionId: string | null;
  /** The catalog exercise, not the session's copy of it. */
  exerciseId: string | null;
  localDate: string;
};

/**
 * The row goes into the same queue as the workout, so a problem reported in a gym
 * basement with no signal is kept exactly like the sets around it.
 */
export function queueIssue(context: IssueContext, input: IssueInput): string {
  const id = randomUUID();

  enqueue('issues', id, {
    id,
    user_id: context.userId,
    program_id: context.programId,
    session_id: context.sessionId,
    exercise_id: context.exerciseId,
    local_date: context.localDate,
    type: input.type,
    body_area: input.bodyArea,
    intensity: input.intensity,
    text: input.text,
  });

  return id;
}
