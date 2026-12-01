import { startNewThread } from '@/features/coach/current-thread';
import { beginLeavingImages } from '@/features/exercises/image-cache';
import { supabase } from '@/lib/supabase';

import { forgetAccount } from './forget';

/**
 * Leaves the account. Image work stops first, so none starts in its name meanwhile, and
 * the picture cache is emptied after: it keys pictures by path, my own photos included,
 * and the next account on this phone must not be shown them, even without signal.
 *
 * A sign out the server refused keeps the session, so the account is still signed in:
 * nothing of it is forgotten and the pictures come back. False then.
 */
let leaving: Promise<boolean> | null = null;

/** A second tap while leaving gets the same answer instead of a second leaving. */
export function leaveAccount(userId: string | undefined): Promise<boolean> {
  leaving ??= leave(userId).finally(() => {
    leaving = null;
  });
  return leaving;
}

async function leave(userId: string | undefined): Promise<boolean> {
  const images = beginLeavingImages();
  const { error } = await supabase.auth.signOut().catch((thrown: unknown) => ({ error: thrown }));

  if (error) {
    images.cancel();
    return false;
  }

  forgetAccount(userId);
  // The next account starts on a conversation of its own, not on an id of this one.
  startNewThread();
  images.done();
  return true;
}
