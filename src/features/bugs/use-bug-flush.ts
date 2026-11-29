import NetInfo from '@react-native-community/netinfo';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { flushBugs } from './flush';

/**
 * Sends waiting bug notes on the same moments as the workout queue (sign-in, network
 * back, app in front) but on a loop of their own, so neither can hold up the other.
 */
export function useBugFlush(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;

    void flushBugs();

    const network = NetInfo.addEventListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false) {
        void flushBugs();
      }
    });

    const app = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        void flushBugs();
      }
    });

    return () => {
      network();
      app.remove();
    };
  }, [enabled]);
}
