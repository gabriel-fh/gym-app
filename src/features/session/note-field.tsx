import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, TextInput } from 'react-native';

import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { fontFamily, typeScale } from '@/theme/tokens';

import { useSessionStore } from './store';

/** How long the typing has to stop for the note to be written: a word, not a letter. */
export const NOTE_SAVE_MS = 600;

/**
 * What I learned about the movement, kept with it from one workout to the next.
 *
 * It does not wait for the blur: on Android, closing the keyboard or leaving by the back
 * gesture never blurs a field, and a note typed that way was lost without a word.
 */
export function NoteField({ exerciseId, initial }: { exerciseId: string; initial: string }) {
  const colors = useThemeColors();
  const saveNote = useSessionStore((state) => state.saveNote);
  const [note, setNote] = useState(initial);
  const unsaved = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const save = useCallback(() => {
    clearTimeout(timer.current);
    if (unsaved.current === null) return;

    const text = unsaved.current.trim();
    unsaved.current = null;
    saveNote(exerciseId, text);
  }, [exerciseId, saveNote]);

  useEffect(() => {
    const app = AppState.addEventListener('change', (status) => {
      if (status !== 'active') save();
    });

    return () => {
      app.remove();
      save();
    };
  }, [save]);

  return (
    <TextInput
      accessibilityLabel={strings.session.note}
      value={note}
      onChangeText={(text) => {
        setNote(text);
        unsaved.current = text;
        clearTimeout(timer.current);
        timer.current = setTimeout(save, NOTE_SAVE_MS);
      }}
      onBlur={save}
      placeholder={strings.session.notePlaceholder}
      placeholderTextColor={colors.textMuted}
      multiline
      style={{
        minHeight: 88,
        fontFamily: fontFamily.regular,
        fontSize: typeScale.body.size,
        color: colors.text,
        textAlignVertical: 'top',
      }}
      className="rounded-md bg-surface px-4 py-3.5"
    />
  );
}
