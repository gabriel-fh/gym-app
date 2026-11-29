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

import { Button } from '@/components/ui/button';
import { Body, Caption, Headline, Label } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { radius, typeScale } from '@/theme/tokens';

import { clearBugDraft, readBugDraft, useBugSheet, writeBugDraft } from './draft';
import { flushBugs } from './flush';
import { buildInfo } from './metadata';
import { BUG_TEXT_MAX, cleanBugText, isValidBugText } from './model';
import { enqueueReport } from './queue';

/**
 * The one sheet for noting a bug of the app, mounted once at the root so any screen can
 * ask for it. The note is in the phone the moment Salvar is tapped; the server gets it
 * when there is a network. What was typed survives the sheet being closed by mistake.
 */
type FormProps = {
  userId: string | null;
  requestedRoute: string;
  onDone: () => void;
};

/**
 * The form, born anew on each request with the draft this account left, if any, so it
 * opens on the screen the unfinished note was started on.
 */
function NoteForm({ userId, requestedRoute, onDone }: FormProps) {
  const colors = useThemeColors();
  const [initial] = useState(() => (userId ? readBugDraft(userId) : null));
  const route = initial?.route ?? requestedRoute;
  const [text, setText] = useState(initial?.text ?? '');
  const [saved, setSaved] = useState(false);

  const type = (next: string) => {
    setText(next);
    if (userId) {
      writeBugDraft({ userId, route, text: next });
    }
  };

  const save = () => {
    if (!userId || !isValidBugText(text)) return;

    enqueueReport(userId, randomUUID(), {
      text: cleanBugText(text),
      route,
      capturedAt: new Date().toISOString(),
      ...buildInfo(),
    });
    clearBugDraft(userId);
    setSaved(true);
    void flushBugs();
  };

  const discard = () => {
    if (userId) clearBugDraft(userId);
    setText('');
    onDone();
  };

  const tooLong = cleanBugText(text).length > BUG_TEXT_MAX;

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
        <Body numberOfLines={1}>{route}</Body>
      </View>

      <View className="gap-2">
        <Label>{strings.bugs.text}</Label>
        <BottomSheetTextInput
          value={text}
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
            fontSize: typeScale.body.size,
            textAlignVertical: 'top',
          }}
        />
        {tooLong ? (
          <Caption>{strings.bugs.textTooLong.replace('%s', String(BUG_TEXT_MAX))}</Caption>
        ) : null}
      </View>

      <View className="flex-row items-center gap-3">
        <Button label={strings.bugs.discard} variant="ghost" fullWidth={false} onPress={discard} />
        <View className="flex-1">
          <Button
            label={strings.bugs.save}
            icon="bug-outline"
            disabled={!userId || !isValidBugText(text)}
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
  const request = useBugSheet((state) => state.request);
  const requestedRoute = useBugSheet((state) => state.route);
  const ref = useRef<BottomSheetModal>(null);

  useEffect(() => {
    if (request > 0 && userId) {
      ref.current?.present();
    }
  }, [request, userId]);

  // Signing out closes it. The draft stays on the phone under its owner.
  useEffect(() => {
    if (!userId) {
      ref.current?.dismiss();
    }
  }, [userId]);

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
    <BottomSheetModal
      ref={ref}
      enablePanDownToClose
      backdropComponent={backdrop}
      backgroundStyle={{ backgroundColor: colors.surface, borderRadius: radius.lg }}
      handleIndicatorStyle={{ backgroundColor: colors.border }}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
    >
      <BottomSheetView>
        <NoteForm
          key={`${request}:${userId ?? ''}`}
          userId={userId}
          requestedRoute={requestedRoute}
          onDone={() => ref.current?.dismiss()}
        />
      </BottomSheetView>
    </BottomSheetModal>
  );
}
