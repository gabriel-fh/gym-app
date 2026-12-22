import { z } from 'zod';

import { themePreferenceSchema } from './theme-preference';

/** What lives in profiles.settings. Read with zod, because the row outlives builds. */
export const userSettingsSchema = z.object({
  reminderHour: z.number().int().min(0).max(23).default(18),
  reminderMinute: z.number().int().min(0).max(59).default(30),
  reminderEnabled: z.boolean().default(true),
  /** The window where no reminder is posted. Equal ends mean there is no window. */
  quietFromHour: z.number().int().min(0).max(23).default(22),
  quietToHour: z.number().int().min(0).max(23).default(7),
  theme: themePreferenceSchema.default('system'),
  /**
   * The reminders of the day: meals, walk, sleep and shopping. Off until asked for, and
   * while on, the hour of the workout is `reminderHour`, so no two notices say the same.
   */
  dayReminders: z.boolean().default(false),
  restSound: z.enum(['twoBeeps', 'soft']).default('twoBeeps'),
  restAutoStart: z.boolean().default(true),
  showRir: z.boolean().default(false),
});

export type UserSettings = z.infer<typeof userSettingsSchema>;

export const defaultSettings: UserSettings = userSettingsSchema.parse({});

export function parseSettings(value: unknown): UserSettings {
  const parsed = userSettingsSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : defaultSettings;
}
