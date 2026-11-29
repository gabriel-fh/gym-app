import { useSegments } from 'expo-router';

import { useBugSheet } from './draft';
import { routePattern } from './model';

/** Opens the bug sheet on the screen this is called from, read at the moment of the tap. */
export function useNoteBug(): () => void {
  const segments = useSegments();
  const open = useBugSheet((state) => state.open);
  return () => open(routePattern(segments));
}
