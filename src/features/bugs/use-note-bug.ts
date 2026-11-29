import { useSegments } from 'expo-router';

import { useSession } from '@/features/auth/session-provider';

import { useBugSheet } from './draft';
import { routePattern } from './model';

/**
 * Opens the bug sheet on the screen this is called from, read at the moment of the tap,
 * for the account signed in. Signed out, there is nobody to note it for.
 */
export function useNoteBug(): (() => void) | null {
  const segments = useSegments();
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const open = useBugSheet((state) => state.open);

  return userId ? () => open(routePattern(segments), userId) : null;
}
