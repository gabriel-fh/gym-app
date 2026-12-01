import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { localDateToday, type LocalDate } from './local-date';

/**
 * Today on the phone's calendar, kept current: it turns at midnight and is read again when
 * the app comes back to the front, so a screen left open overnight does not offer
 * yesterday's workout.
 */
export function useLocalDate(): LocalDate {
  const [today, setToday] = useState(() => localDateToday());

  useEffect(() => {
    const check = () => setToday(localDateToday());
    let timer: ReturnType<typeof setTimeout> | null = null;

    const schedule = () => {
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      timer = setTimeout(() => {
        check();
        schedule();
      }, midnight.getTime() - now.getTime());
    };

    schedule();
    const app = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        check();
      }
    });

    return () => {
      if (timer) {
        clearTimeout(timer);
      }
      app.remove();
    };
  }, []);

  return today;
}
