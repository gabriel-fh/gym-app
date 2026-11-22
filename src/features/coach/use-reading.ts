import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';

export type Reading = {
  /** False while no Portuguese voice is installed: English reading Portuguese is worse than silence. */
  available: boolean;
  /** The turn being read out loud, or null when the app is quiet. */
  speaking: string | null;
  /** Reads this turn, or stops it if it is the one already being read. */
  toggle: (id: string, text: string) => void;
};

type Pick = {
  /** The best voice on the phone, usually one that is synthesised on Google's servers. */
  first: string | null;
  /** A voice that lives on the phone, for when there is no signal in the gym. */
  offline: string | null;
};

const NONE: Pick = { first: null, offline: null };

/**
 * Android answers with codes like `pt-BR` or `por-BRA`, depending on the engine, and
 * lists European Portuguese beside ours. Brazil first; then the server voice, which is
 * the one that does not sound like a robot reading a list.
 */
function score({ language, identifier }: Speech.Voice): number {
  const code = language.toLowerCase().replace('_', '-');
  const name = identifier.toLowerCase();

  const region = code.startsWith('pt-br') || code.startsWith('por-bra') ? 100 : 50;
  const engine = name.includes('network') ? 10 : 0;

  if (code.startsWith('pt') || code.startsWith('por')) {
    return region + engine;
  }

  return 0;
}

function best(voices: Speech.Voice[], only?: (voice: Speech.Voice) => boolean): string | null {
  const chosen = voices
    .filter((voice) => score(voice) > 0 && (!only || only(voice)))
    .sort((a, b) => score(b) - score(a))[0];

  return chosen?.identifier ?? null;
}

/**
 * The coach read out loud, for the answer I do not want to stop and read in the middle
 * of a set. One turn at a time: a second tap on the same turn stops it, and a tap on
 * another turn takes the voice over.
 *
 * The voice is picked by hand instead of trusting `language`. Asking for pt-BR on a
 * phone without it does not fail: Android reads the Portuguese out in English. The
 * server voice is asked for first and the phone's own voice answers for it when the
 * call fails, which is what happens in a gym with no signal.
 */
export function useReading(): Reading {
  const [voices, setVoices] = useState<Pick>(NONE);
  const [speaking, setSpeaking] = useState<string | null>(null);
  const retried = useRef(false);

  useEffect(() => {
    let cancelled = false;

    Speech.getAvailableVoicesAsync()
      .then((list) => {
        if (cancelled) {
          return;
        }

        setVoices({
          first: best(list),
          offline: best(list, (voice) => !voice.identifier.toLowerCase().includes('network')),
        });
      })
      .catch(() => setVoices(NONE));

    return () => {
      cancelled = true;
      void Speech.stop();
    };
  }, []);

  const say = useCallback((text: string, voice: string | null, onError: () => void) => {
    Speech.speak(text, {
      language: 'pt-BR',
      voice: voice ?? undefined,
      onDone: () => setSpeaking(null),
      onStopped: () => setSpeaking(null),
      onError,
    });
  }, []);

  const toggle = useCallback(
    (id: string, text: string) => {
      void Speech.stop();

      if (speaking === id) {
        setSpeaking(null);
        return;
      }

      setSpeaking(id);
      retried.current = false;

      say(text, voices.first, () => {
        if (retried.current || !voices.offline || voices.offline === voices.first) {
          setSpeaking(null);
          return;
        }

        retried.current = true;
        say(text, voices.offline, () => setSpeaking(null));
      });
    },
    [say, speaking, voices],
  );

  return { available: voices.first !== null, speaking, toggle };
}
