import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';

import { voiceFor } from './speak';

export type Reading = {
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
 * Two voices, in order. First the one synthesised in the cloud, which is the only one
 * that sounds like a person; the audio comes back as a file and is kept, so the same
 * answer is never paid for twice. When that fails, for no signal, no key or a month
 * that ran out of its free characters, Android's own voice reads it instead. It is
 * robotic, but a robot reading is better than a button that does nothing.
 */
export function useReading(): Reading {
  const [voices, setVoices] = useState<Pick>(NONE);
  const [speaking, setSpeaking] = useState<string | null>(null);

  const player = useRef<AudioPlayer | null>(null);
  // Each turn gets a number. A fetch that lands after I pressed stop belongs to a dead
  // number and is thrown away instead of starting to talk on its own.
  const turn = useRef(0);

  useEffect(() => {
    let cancelled = false;

    Speech.getAvailableVoicesAsync()
      .then((list) => {
        if (!cancelled) {
          setVoices({
            first: best(list),
            offline: best(list, (voice) => !voice.identifier.toLowerCase().includes('network')),
          });
        }
      })
      .catch(() => setVoices(NONE));

    return () => {
      cancelled = true;
    };
  }, []);

  const quiet = useCallback(() => {
    turn.current += 1;
    void Speech.stop();

    const current = player.current;
    player.current = null;

    if (current) {
      try {
        current.pause();
        current.release();
      } catch {
        // Already gone.
      }
    }
  }, []);

  useEffect(() => quiet, [quiet]);

  const say = useCallback(
    (text: string, voice: string | null, onError: () => void) => {
      Speech.speak(text, {
        language: 'pt-BR',
        voice: voice ?? undefined,
        onDone: () => setSpeaking(null),
        onStopped: () => setSpeaking(null),
        onError,
      });
    },
    [],
  );

  const fallback = useCallback(
    (text: string) => {
      if (!voices.first) {
        setSpeaking(null);
        return;
      }

      say(text, voices.first, () => {
        if (!voices.offline || voices.offline === voices.first) {
          setSpeaking(null);
          return;
        }

        say(text, voices.offline, () => setSpeaking(null));
      });
    },
    [say, voices],
  );

  const toggle = useCallback(
    (id: string, text: string) => {
      const again = speaking === id;

      quiet();

      if (again) {
        setSpeaking(null);
        return;
      }

      setSpeaking(id);

      const mine = turn.current;

      void (async () => {
        try {
          const uri = await voiceFor(id, text);

          if (mine !== turn.current) {
            return;
          }

          const made = createAudioPlayer(uri);
          player.current = made;

          made.addListener('playbackStatusUpdate', (status) => {
            if (status.didJustFinish && mine === turn.current) {
              setSpeaking(null);
            }
          });

          made.play();
        } catch {
          if (mine === turn.current) {
            fallback(text);
          }
        }
      })();
    },
    [fallback, quiet, speaking],
  );

  return { speaking, toggle };
}
