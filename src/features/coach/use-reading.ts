import * as Speech from 'expo-speech';
import { useCallback, useEffect, useState } from 'react';

export type Reading = {
  /** False while no Portuguese voice is installed: English reading Portuguese is worse than silence. */
  available: boolean;
  /** The turn being read out loud, or null when the app is quiet. */
  speaking: string | null;
  /** Reads this turn, or stops it if it is the one already being read. */
  toggle: (id: string, text: string) => void;
};

/**
 * Android answers with codes like `pt-BR` or `por-BRA`, depending on the engine, and
 * lists European Portuguese beside ours. Brazil first, then any Portuguese, and within
 * each the voice that lives on the phone: a network voice fails with no signal.
 */
function rank({ language, identifier }: Speech.Voice): number {
  const code = language.toLowerCase().replace('_', '-');
  const local = identifier.toLowerCase().includes('local') ? 1 : 0;

  if (code.startsWith('pt-br') || code.startsWith('por-bra')) {
    return 10 + local;
  }

  if (code.startsWith('pt') || code.startsWith('por')) {
    return 5 + local;
  }

  return 0;
}

/**
 * The coach read out loud, for the answer I do not want to stop and read in the middle
 * of a set. One turn at a time: a second tap on the same turn stops it, and a tap on
 * another turn takes the voice over.
 *
 * The voice is picked by hand instead of trusting `language`. Asking for pt-BR on a
 * phone without it does not fail: Android reads the Portuguese out in English.
 */
export function useReading(): Reading {
  const [voice, setVoice] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    Speech.getAvailableVoicesAsync()
      .then((voices) => {
        if (cancelled) {
          return;
        }

        const best = voices.reduce<Speech.Voice | null>(
          (chosen, option) =>
            rank(option) > 0 && (!chosen || rank(option) > rank(chosen)) ? option : chosen,
          null,
        );

        setVoice(best?.identifier ?? null);
      })
      .catch(() => setVoice(null));

    return () => {
      cancelled = true;
      void Speech.stop();
    };
  }, []);

  const toggle = useCallback(
    (id: string, text: string) => {
      void Speech.stop();

      if (speaking === id) {
        setSpeaking(null);
        return;
      }

      setSpeaking(id);

      Speech.speak(text, {
        language: 'pt-BR',
        voice: voice ?? undefined,
        onDone: () => setSpeaking(null),
        onStopped: () => setSpeaking(null),
        onError: () => setSpeaking(null),
      });
    },
    [speaking, voice],
  );

  return { available: voice !== null, speaking, toggle };
}
