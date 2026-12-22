import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetTextInput,
  BottomSheetView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { randomUUID } from 'expo-crypto';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Body, Caption, Headline, Label } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { fontFamily, radius, typeScale } from '@/theme/tokens';

import { clearBugDraft, readBugDraft, saveBugNote, useBugSheet, writeBugDraft } from './draft';
import { flushBugs } from './flush';
import { BUG_TEXT_MAX, cleanBugText, isValidBugText } from './model';
import { screenName } from './screen-name';

type FormProps = {
  userId: string;
  requestedRoute: string;
  onDone: () => void;
};

/**
 * The form, born anew on each request with the draft this account left, if any, so it
 * opens on the screen the unfinished note was started on, under the id it will keep.
 */
function NoteForm({ userId, requestedRoute, onDone }: FormProps) {
  const colors = useThemeColors();
  const [draft, setDraft] = useState(
    () => readBugDraft(userId) ?? { id: randomUUID(), route: requestedRoute, text: '' },
  );
  const [saved, setSaved] = useState(false);

  const type = (text: string) => {
    const next = { ...draft, text };
    setDraft(next);
    writeBugDraft(userId, next);
  };

  const save = () => {
    if (!isValidBugText(draft.text)) return;

    saveBugNote(userId, draft);
    setSaved(true);
    void flushBugs();
  };

  const discard = () => {
    clearBugDraft(userId);
    onDone();
  };

  if (saved) {
    return (
      <View className="gap-5 px-5 pb-10 pt-2">
        <View className="gap-1">
          <Headline accessibilityRole="header">{strings.bugs.saved}</Headline>
          <Caption>{strings.bugs.savedBody}</Caption>
        </View>
        <Button label={strings.common.close} variant="secondary" onPress={onDone} />
      </View>
    );
  }

  return (
    <View className="gap-5 px-5 pb-10 pt-2">
      <View className="gap-1">
        <Headline accessibilityRole="header">{strings.bugs.title}</Headline>
        <Caption>{strings.bugs.subtitle}</Caption>
      </View>

      <View className="gap-1.5">
        <Label>{strings.bugs.screen}</Label>
        <Body numberOfLines={1}>{screenName(draft.route)}</Body>
      </View>

      <View className="gap-2">
        <Label>{strings.bugs.text}</Label>
        <BottomSheetTextInput
          value={draft.text}
          onChangeText={type}
          accessibilityLabel={strings.bugs.text}
          placeholder={strings.bugs.textPlaceholder}
          placeholderTextColor={colors.textMuted}
          multiline
          autoFocus
          style={{
            minHeight: 112,
            padding: 14,
            borderRadius: radius.sm,
            backgroundColor: colors.surfaceMuted,
            color: colors.text,
            fontFamily: fontFamily.regular,
            fontSize: typeScale.body.size,
            textAlignVertical: 'top',
          }}
        />
        {cleanBugText(draft.text).length > BUG_TEXT_MAX ? (
          <Caption>{strings.bugs.textTooLong.replace('%s', String(BUG_TEXT_MAX))}</Caption>
        ) : null}
      </View>

      <View className="flex-row items-center gap-3">
        <Button label={strings.bugs.discard} variant="ghost" fullWidth={false} onPress={discard} />
        <View className="flex-1">
          <Button
            label={strings.bugs.save}
            icon="bug-outline"
            disabled={!isValidBugText(draft.text)}
            onPress={save}
          />
        </View>
      </View>
    </View>
  );
}

/**
 * The one sheet for noting a bug of the app, mounted once at the root so any screen can
 * ask for it. The note is in the phone the moment Salvar is tapped; the server gets it
 * when there is a network. What was typed survives the sheet being closed by mistake.
 */
export function BugSheet() {
  const colors = useThemeColors();
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const active = useBugSheet((state) => state.active);
  const close = useBugSheet((state) => state.close);
  const ref = useRef<BottomSheetModal>(null);
  const presented = useRef(0);

  useEffect(() => {
    if (!active) return;

    // A request of another account, or of nobody now signed in, is not answered.
    if (active.userId !== userId) {
      ref.current?.dismiss();
      close();
      return;
    }

    if (active.nonce !== presented.current) {
      presented.current = active.nonce;
      ref.current?.present();
    }
  }, [active, userId, close]);

  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={0.4}
        pressBehavior="close"
      />
    ),
    [],
  );

  return (
    <Sheet
      ref={ref}
      onDismiss={close}
      enablePanDownToClose
      backdropComponent={backdrop}
      backgroundStyle={{ backgroundColor: colors.surface, borderRadius: radius.lg }}
      handleIndicatorStyle={{ backgroundColor: colors.border }}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
    >
      <BottomSheetView>
        {active && active.userId === userId ? (
          <NoteForm
            key={active.nonce}
            userId={active.userId}
            requestedRoute={active.route}
            onDone={() => ref.current?.dismiss()}
          />
        ) : null}
      </BottomSheetView>
    </Sheet>
  );
}
