import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

function read(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

/** Minutes since midnight on the phone's clock, kept current while the screen is open. */
export function useMinutes(): number {
  const [minutes, setMinutes] = useState(read);

  useEffect(() => {
    const check = () => setMinutes(read());
    const timer = setInterval(check, 60_000);
    const app = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        check();
      }
    });

    return () => {
      clearInterval(timer);
      app.remove();
    };
  }, []);

  return minutes;
}
