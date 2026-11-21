import * as Linking from 'expo-linking';

import { supabase } from '@/lib/supabase';
import { strings } from '@/strings';

import { authErrorMessage } from './errors';

/** Where the links Supabase sends land. One path per intent, so the app can tell them apart. */
export const confirmRedirectUrl = Linking.createURL('auth/callback');
export const recoveryRedirectUrl = Linking.createURL('auth/recovery');

/**
 * Turns the code on a confirmation or recovery link into a session. The PKCE
 * verifier is already on the device, so the link only works on the phone that
 * asked for it. Returns null when it worked, or a message to show when it did not.
 */
export async function exchangeLink(
  params: Record<string, string | string[] | undefined>,
): Promise<string | null> {
  if (params.error || params.error_description) {
    return strings.auth.linkExpired;
  }

  const code = typeof params.code === 'string' ? params.code : null;

  if (!code) {
    return strings.auth.linkExpired;
  }

  const { error } = await supabase.auth.exchangeCodeForSession(code);

  return authErrorMessage(error);
}
