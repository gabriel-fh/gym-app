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

/** Android answers with codes like `pt-BR` or `por-BRA`, depending on the engine. */
function isPortuguese(language: string | undefined): boolean {
  const code = language?.toLowerCase() ?? '';

  return code.startsWith('pt') || code.startsWith('por');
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

        const ours = voices.find((option) => isPortuguese(option.language));
        setVoice(ours?.identifier ?? null);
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
