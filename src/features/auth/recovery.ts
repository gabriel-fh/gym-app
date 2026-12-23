import { supabase } from '@/lib/supabase';
import { strings } from '@/strings';

import { authErrorMessage } from './errors';
import { recoveryRedirectUrl } from './exchange';

/** Longer than any code the server is set to send; a paste brings spaces that do not count. */
const CODE_MAX = 10;

export function codeDigits(text: string): string {
  return text.replace(/\D/g, '').slice(0, CODE_MAX);
}

/** Sends the code. Returns null when it went, or a message to show when it did not. */
export async function sendRecoveryCode(email: string): Promise<string | null> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: recoveryRedirectUrl,
  });

  return authErrorMessage(error);
}

/**
 * Turns the code read in the email into a session, good for setting a new password. Unlike
 * a link, it can be read on any device and typed on this one.
 */
export async function verifyRecoveryCode(email: string, code: string): Promise<string | null> {
  const { error } = await supabase.auth.verifyOtp({
    email: email.trim(),
    token: code,
    type: 'recovery',
  });

  return error?.code === 'otp_expired' ? strings.auth.codeInvalid : authErrorMessage(error);
}
