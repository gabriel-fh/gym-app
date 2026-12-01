import { dropSavedCache, queryClient } from '@/lib/query-client';
import { appStorage } from '@/lib/storage';

export function profileKey(userId: string): string {
  return `profile.${userId}`;
}

/**
 * After a sign out on purpose, what the app read for that account leaves the phone: the
 * screens' cache and the saved profile, which the next person to sign in could otherwise
 * find on disk. What the account wrote and has not sent stays, under its id, and goes
 * out only when the same account signs in again.
 */
export function forgetAccount(userId: string | null | undefined): void {
  queryClient.clear();
  dropSavedCache();

  if (userId) {
    appStorage.remove(profileKey(userId));
  }
}
