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

import { Sheet } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Body, Caption, Headline, ScreenTitle } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { writeDecimal } from '@/lib/decimal';
import { isWaiting } from '@/lib/is-waiting';
import { fromLocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { radius } from '@/theme/tokens';

import { useBodyMetrics } from './use-body-metrics';

function Row({
  label,
  value,
  note,
  waiting = false,
}: {
  label: string;
  value: string;
  note?: string;
  waiting?: boolean;
}) {
  if (waiting) {
    return (
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`${label}: ${strings.common.loading}`}
        className="flex-1 gap-1"
      >
        <Caption>{label}</Caption>
        <Skeleton width={88} height={32} tone="muted" />
        <View className="h-[18px] justify-center">
          <Skeleton width={56} height={12} tone="muted" />
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 gap-1">
      <Caption>{label}</Caption>
      <ScreenTitle style={{ fontVariant: ['tabular-nums'] }}>{value}</ScreenTitle>
      {note ? <Caption>{note}</Caption> : null}
    </View>
  );
}

/**
 * Height and weight do not belong in the settings table: they are two numbers about
 * the body, read now and then, not switches. They open from the name.
 */
export const ProfileDetailsSheet = forwardRef<BottomSheetModal>(
  function ProfileDetailsSheet(_props, ref) {
    const { session, profile } = useSession();
    const colors = useThemeColors();
    const metrics = useBodyMetrics(session?.user.id);

    const backdrop = useCallback(
      (props: BottomSheetBackdropProps) => (
        <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.4} />
      ),
      [],
    );

    const weighedOn = metrics.data?.local_date
      ? format(fromLocalDate(metrics.data.local_date), "d 'de' MMM", { locale: ptBR })
      : undefined;

    // A weight that could not be read is not a weight that was never taken.
    const unread = metrics.isPending
      ? strings.common.offline
      : metrics.isError && !metrics.data
        ? strings.profile.weightFailed
        : undefined;

    return (
      <Sheet
        ref={ref}
        backdropComponent={backdrop}
        backgroundStyle={{ backgroundColor: colors.surface, borderRadius: radius.lg }}
        handleIndicatorStyle={{ backgroundColor: colors.border }}
      >
        <BottomSheetView>
          <View className="gap-6 px-5 pb-10 pt-2">
            <View className="gap-1">
              <Headline>{profile?.display_name?.trim() || strings.tabs.profile}</Headline>
              <Caption>{session?.user.email ?? '-'}</Caption>
            </View>

            <View className="flex-row gap-4">
              <Row
                label={strings.profile.height}
                value={profile?.height_cm ? `${profile.height_cm} cm` : '-'}
              />
              <Row
                label={strings.profile.weight}
                value={metrics.data?.weight_kg ? `${writeDecimal(metrics.data.weight_kg)} kg` : '-'}
                note={weighedOn ?? unread}
                waiting={isWaiting(metrics)}
              />
            </View>

            <View className="gap-1">
              <Caption>{strings.profile.equipment}</Caption>
              <Body>{profile?.equipment.length ? profile.equipment.join(', ') : '-'}</Body>
            </View>
          </View>
        </BottomSheetView>
      </Sheet>
    );
  },
);
