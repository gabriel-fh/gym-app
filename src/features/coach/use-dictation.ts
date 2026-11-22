import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
  type ExpoSpeechRecognitionErrorCode,
} from 'expo-speech-recognition';
import { useCallback, useEffect, useRef, useState } from 'react';

import { strings } from '@/strings';

type Options = {
  /** Called with everything the field should hold: what was typed plus what was said. */
  write: (value: string) => void;
};

export type Dictation = {
  available: boolean;
  listening: boolean;
  /** Zero to one, for the pulse under the button. */
  level: number;
  error: string | null;
  /** Takes what is already typed, so speech is added to it instead of pasted over it. */
  start: (base: string) => Promise<void>;
  stop: () => void;
};

function messageFor(code: ExpoSpeechRecognitionErrorCode): string | null {
  if (code === 'aborted') {
    return null;
  }

  if (code === 'not-allowed' || code === 'service-not-allowed') {
    return strings.coach.micDenied;
  }

  if (code === 'no-speech' || code === 'speech-timeout') {
    return strings.coach.micSilent;
  }

  return strings.coach.micFailed;
}

/** One space between what was typed and what was said, and none at the edges. */
function join(base: string, said: string): string {
  if (!base) {
    return said;
  }

  return said ? `${base} ${said}` : base;
}

/**
 * Dictation for the Coach field. Android's own recognizer does the work, so nothing is
 * recorded to a file and no audio leaves the phone to be transcribed elsewhere.
 *
 * It runs in continuous mode on purpose. The one-shot mode plays a beep at each end of
 * the recognizer's own session, and in continuous mode Android takes the microphone
 * from a different source, which is silent. The cost is that a long sentence arrives as
 * several final segments, so the finished ones are kept and the segment in flight is
 * shown after them.
 */
export function useDictation({ write }: Options): Dictation {
  const [available] = useState(() => {
    try {
      return ExpoSpeechRecognitionModule.isRecognitionAvailable();
    } catch {
      return false;
    }
  });

  const [listening, setListening] = useState(false);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const base = useRef('');
  const settled = useRef('');

  useSpeechRecognitionEvent('start', () => setListening(true));

  useSpeechRecognitionEvent('end', () => {
    setListening(false);
    setLevel(0);
  });

  useSpeechRecognitionEvent('result', (event) => {
    const said = event.results[0]?.transcript ?? '';

    if (event.isFinal) {
      settled.current = join(settled.current, said);
      write(join(base.current, settled.current));
      return;
    }

    write(join(base.current, join(settled.current, said)));
  });

  useSpeechRecognitionEvent('volumechange', (event) => {
    setLevel(Math.max(0, Math.min(1, event.value / 10)));
  });

  useSpeechRecognitionEvent('error', (event) => {
    setListening(false);
    setLevel(0);
    setError(messageFor(event.error));
  });

  const stop = useCallback(() => {
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {
      setListening(false);
    }
  }, []);

  // A session left running would hold the microphone after the screen is gone.
  useEffect(() => {
    return () => {
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        // Nothing was running.
      }
    };
  }, []);

  const start = useCallback(
    async (typed: string) => {
      setError(null);

      try {
        const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();

        if (!permission.granted) {
          setError(strings.coach.micDenied);
          return;
        }

        base.current = typed.trimEnd();
        settled.current = '';

        ExpoSpeechRecognitionModule.start({
          lang: 'pt-BR',
          interimResults: true,
          continuous: true,
          addsPunctuation: true,
          volumeChangeEventOptions: { enabled: true, intervalMillis: 200 },
        });
      } catch {
        setError(strings.coach.micFailed);
      }
    },
    [],
  );

  return { available, listening, level, error, start, stop };
}
