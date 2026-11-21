import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useSessionStore } from './store';

/**
 * The rest ends when it ends. The alarm rings and the row goes back to showing what
 * the phase asks for: a timer that keeps climbing after the alarm turns the one number
 * on the screen into a number about the past, and the next set is what comes next.
 *
 * The timer only runs while the app is awake, so coming back from the background
 * settles whatever ended meanwhile; a rest read from storage is settled on the spot.
 */
export function useRestEnds(): void {
  const rest = useSessionStore((state) => state.draft?.rest ?? null);
  const elapse = useSessionStore((state) => state.elapse);

  useEffect(() => {
    if (!rest || rest.status !== 'running') {
      return;
    }

    const id = setTimeout(elapse, Math.max(0, rest.endsAt - Date.now()));
    const app = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        elapse();
      }
    });

    return () => {
      clearTimeout(id);
      app.remove();
    };
  }, [rest, elapse]);
}
