import { colorScheme } from 'nativewind';
import { z } from 'zod';

import { appStorage, readJson, writeJson } from '@/lib/storage';

export const themePreferenceSchema = z.enum(['light', 'dark', 'system']);

export type ThemePreference = z.infer<typeof themePreferenceSchema>;

const KEY = 'settings.theme';

export function getThemePreference(): ThemePreference {
  return readJson(appStorage, KEY, themePreferenceSchema) ?? 'system';
}

export function setThemePreference(value: ThemePreference): void {
  writeJson(appStorage, KEY, value);
  colorScheme.set(value);
}

/** Applied before the first frame, so the app never flashes the wrong theme. */
export function applyStoredTheme(): void {
  colorScheme.set(getThemePreference());
}
