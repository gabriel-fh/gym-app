import { supabase } from '@/lib/supabase';
import { strings } from '@/strings';

import { authErrorMessage } from './errors';

/**
 * Sets a new password once the current one is proved. The server only asks for the current
 * one when a setting of the project says so, so it is checked by signing in with it: an
 * unlocked phone alone is not enough to take the account.
 *
 * Returns null when it changed, or a message to show when it did not.
 */
export async function changePassword(
  email: string,
  current: string,
  next: string,
): Promise<string | null> {
  const { error: refused } = await supabase.auth.signInWithPassword({ email, password: current });

  if (refused) {
    return refused.code === 'invalid_credentials'
      ? strings.auth.currentPasswordWrong
      : authErrorMessage(refused);
  }

  const { error } = await supabase.auth.updateUser({ password: next, current_password: current });

  return authErrorMessage(error);
}
