import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { forwardRef, useCallback } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Body, Caption, Headline, Label } from '@/components/ui/typography';
import { WorkoutBadge } from '@/components/ui/workout-badge';
import { fromLocalDate, localDateToday, type LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { radius } from '@/theme/tokens';

import type { Day } from './use-day';

type Props = {
  date: LocalDate | null;
  day: Day | undefined;
  onMarkDone: () => void;
  onDismiss: () => void;
};

function title(date: LocalDate): string {
  const written = format(fromLocalDate(date), "EEEE, d 'de' MMMM", { locale: ptBR });
  return written.charAt(0).toUpperCase() + written.slice(1);
}

/**
 * One day of the month, opened from its cell: what the phase asked of it, what came of
 * it, and the one action a past day still accepts. A workout that happened and was
 * never logged is still a workout that happened.
 */
export const DaySheet = forwardRef<BottomSheetModal, Props>(function DaySheet(
  { date, day, onMarkDone, onDismiss },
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

  const past = date !== null && date < localDateToday();
  const owed = day?.kind === 'workout' && day.workout !== null;
  const canMark = past && owed && !day?.session;

  return (
    <BottomSheetModal
      ref={ref}
      onDismiss={onDismiss}
      enablePanDownToClose
      backdropComponent={backdrop}
      backgroundStyle={{ backgroundColor: colors.surface, borderRadius: radius.lg }}
      handleIndicatorStyle={{ backgroundColor: colors.border }}
    >
      <BottomSheetView>
        <View className="gap-5 px-5 pb-10 pt-2">
          <Headline>{date ? title(date) : ''}</Headline>

          {day?.workout ? (
            <View className="flex-row items-center gap-4">
              <WorkoutBadge code={day.workout.code} size={44} today={day.session !== null} />

              <View className="min-w-0 flex-1 gap-0.5">
                <Body numberOfLines={2} className="font-medium">
                  {day.workout.name}
                </Body>
                <Caption style={{ fontVariant: ['tabular-nums'] }}>
                  {strings.calendar.dayPlanned
                    .replace('%s', String(day.workout.exercises))
                    .replace('%s', String(day.workout.estimatedMinutes ?? 0))}
                </Caption>
              </View>
            </View>
          ) : day?.kind ? (
            <Body>{day.title ?? strings.calendar.dayRest}</Body>
          ) : (
            <Caption>{strings.calendar.dayNothing}</Caption>
          )}

          {day?.session ? (
            <View className="gap-1.5 rounded-md bg-surface-muted p-4">
              <Label>
                {day.session.status === 'completed'
                  ? strings.calendar.dayDone
                  : strings.calendar.dayPartial}
              </Label>
              <Caption style={{ fontVariant: ['tabular-nums'] }}>
                {strings.calendar.dayResult
                  .replace('%s', String(day.session.setsDone))
                  .replace('%s', String(day.session.minutes ?? 0))}
              </Caption>
              {day.session.notes ? <Body>{day.session.notes}</Body> : null}
            </View>
          ) : null}

          {canMark ? (
            <View className="gap-2">
              <Button label={strings.calendar.markDone} icon="check" onPress={onMarkDone} />
              <Caption className="text-center">{strings.calendar.markHint}</Caption>
            </View>
          ) : null}
        </View>
      </BottomSheetView>
    </BottomSheetModal>
  );
});
