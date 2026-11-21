import { supabase } from '@/lib/supabase';

import { parseSettings, type UserSettings } from './settings';

/**
 * Settings live on the profile row and go straight to the server, not through the
 * training queue: they are one row, they are small, and a stale setting is a setting
 * that rings at the wrong hour.
 */
export async function saveSettings(
  userId: string,
  current: UserSettings,
  change: Partial<UserSettings>,
): Promise<UserSettings> {
  const next = parseSettings({ ...current, ...change });

  const { error } = await supabase.from('profiles').update({ settings: next }).eq('id', userId);

  if (error) {
    throw error;
  }

  return next;
}
