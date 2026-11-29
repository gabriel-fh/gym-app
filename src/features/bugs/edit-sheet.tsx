import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetTextInput,
  BottomSheetView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { forwardRef, useCallback, useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Body, Caption, Headline, Label } from '@/components/ui/typography';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { radius, typeScale } from '@/theme/tokens';

import type { BugItem } from './compose';
import { BUG_TEXT_MAX, cleanBugText, isValidBugText } from './model';

type Props = {
  item: BugItem | null;
  onSave: (text: string) => void;
  onReopen: () => void;
  onRetry: () => void;
  onClose: () => void;
};

/** One note: its text to fix, and, when it was closed, the way to say it still happens. */
export const BugEditSheet = forwardRef<BottomSheetModal, Props>(function BugEditSheet(
  { item, onSave, onReopen, onRetry, onClose },
  ref,
) {
  const colors = useThemeColors();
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
        {item ? (
          <EditForm
            key={item.id}
            item={item}
            onSave={onSave}
            onReopen={onReopen}
            onRetry={onRetry}
            onClose={onClose}
          />
        ) : null}
      </BottomSheetView>
    </BottomSheetModal>
  );
});

/** Born with the note's text, so a note opened after another starts from its own words. */
function EditForm({ item, onSave, onReopen, onRetry, onClose }: Props & { item: BugItem }) {
  const colors = useThemeColors();
  const [text, setText] = useState(item.text);
  const changed = cleanBugText(text) !== item.text;
  const closed = item.status !== 'open';

  return (
    <View className="gap-5 px-5 pb-10 pt-2">
      <View className="gap-1">
        <Headline accessibilityRole="header">{strings.bugs.edit}</Headline>
        <Caption numberOfLines={1}>{item.route}</Caption>
      </View>

      {item.notice === 'reopenConflict' ? <Body>{strings.bugs.reopenConflict}</Body> : null}

      {item.sync === 'temporary' || item.sync === 'rejected' ? (
        <View className="gap-2 rounded-md bg-surface-muted p-4">
          <Body>
            {item.sync === 'rejected' ? strings.bugs.syncRejected : strings.bugs.syncTemporary}
          </Body>
          {item.sync === 'temporary' ? (
            <Button
              label={strings.bugs.retry}
              variant="secondary"
              icon="refresh"
              onPress={onRetry}
            />
          ) : null}
        </View>
      ) : null}

      {closed && item.fixed_note ? (
        <View className="gap-1 rounded-md bg-surface-muted p-4">
          <Label>
            {item.status === 'fixed' ? strings.bugs.statusFixed : strings.bugs.statusNotABug}
          </Label>
          <Body>{item.fixed_note}</Body>
        </View>
      ) : null}

      <View className="gap-2">
        <Label>{strings.bugs.text}</Label>
        <BottomSheetTextInput
          value={text}
          onChangeText={setText}
          accessibilityLabel={strings.bugs.text}
          multiline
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
        {cleanBugText(text).length > BUG_TEXT_MAX ? (
          <Caption>{strings.bugs.textTooLong.replace('%s', String(BUG_TEXT_MAX))}</Caption>
        ) : null}
      </View>

      {closed ? (
        <View className="gap-2">
          <Caption>{strings.bugs.reopenHint}</Caption>
          <Button
            label={strings.bugs.reopen}
            variant="secondary"
            icon="restore"
            onPress={onReopen}
          />
        </View>
      ) : null}

      <View className="flex-row items-center gap-3">
        <Button label={strings.common.close} variant="ghost" fullWidth={false} onPress={onClose} />
        <View className="flex-1">
          <Button
            label={strings.bugs.save}
            disabled={!changed || !isValidBugText(text)}
            onPress={() => onSave(text)}
          />
        </View>
      </View>
    </View>
  );
}
