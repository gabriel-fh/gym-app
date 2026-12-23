import type { AuthError } from '@supabase/supabase-js';

import { strings } from '@/strings';

/**
 * Supabase answers in English with a stable code. The screen shows pt-BR, and an
 * unknown code never leaks a raw server message into the interface.
 */
export function authErrorMessage(error: AuthError | null): string | null {
  if (!error) {
    return null;
  }

  switch (error.code) {
    case 'invalid_credentials':
      return strings.auth.invalidCredentials;
    case 'email_not_confirmed':
      return strings.auth.emailNotConfirmed;
    case 'user_already_exists':
    case 'email_exists':
      return strings.auth.emailTaken;
    case 'weak_password':
      return strings.auth.weakPassword;
    case 'same_password':
      return strings.auth.samePassword;
    case 'current_password_mismatch':
      return strings.auth.currentPasswordWrong;
    case 'validation_failed':
      return strings.auth.invalidEmail;
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return strings.auth.tooManyRequests;
    case 'signup_disabled':
      return strings.auth.signupsClosed;
    case 'otp_expired':
    case 'flow_state_expired':
    case 'flow_state_not_found':
      return strings.auth.linkExpired;
    default:
      return error.message.toLowerCase().includes('network')
        ? strings.errors.network
        : strings.errors.unexpected;
  }
}
