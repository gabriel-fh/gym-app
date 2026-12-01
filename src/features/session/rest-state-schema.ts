import { z } from 'zod';

/**
 * The stored shape of the rest. It lives apart from `rest-timer.ts` so that module
 * stays pure arithmetic with no dependency on zod, and so the schema can be read by
 * the session draft without a cycle.
 */
export const restStateSchema = z.union([
  z.object({ status: z.literal('idle'), lastRestId: z.string().optional() }),
  z.object({
    status: z.literal('running'),
    endsAt: z.number(),
    plannedSeconds: z.number().int().min(0),
    notificationId: z.string().nullable(),
    /** The exercise this rest belongs to. One rest runs, on one block. */
    exerciseId: z.string().nullable().default(null),
    /** A rest saved before generations existed reads as one with no generation. */
    restId: z.string().default(''),
  }),
]);

export type StoredRestState = z.infer<typeof restStateSchema>;
