import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconBadge } from '@/components/ui/icon-badge';
import { AnimatedProgressBar } from '@/components/ui/reacticx/organisms/progress';
import { Screen } from '@/components/ui/screen';
import { Body, Muted, Numeral, SectionLabel } from '@/components/ui/typography';
import { WeekStrip, type DayMark } from '@/components/ui/week-strip';
import { useSession } from '@/features/auth/session-provider';
import { useToday, type TodayItem } from '@/features/today/use-today';
import { fromLocalDate, isoWeekday } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

const KIND_ICON = {
  workout: 'dumbbell',
  active_recovery: 'walk',
  rest: 'sleep',
  assessment: 'clipboard-text-outline',
} as const;

function itemHeadline(item: TodayItem): string {
  if (item.workout) {
    return `Treino ${item.workout.code}`;
  }

  return item.title ?? strings.today.phase;
}

function itemDetail(item: TodayItem): string | null {
  if (item.workout) {
    const parts = [`${item.workout.exerciseCount} exercícios`];
    if (item.workout.estimatedMinutes) {
      parts.push(`${item.workout.estimatedMinutes} min`);
    }
    return parts.join(' · ');
  }

  return item.notes;
}

export default function TodayScreen() {
  const { session, profile } = useSession();
  const colors = useThemeColors();
  const today = useToday(session?.user.id);

  const data = today.data;
  const weekday = data ? isoWeekday(data.localDate) : 1;

  // Seven marks, Monday first. Until sessions exist, only today is live.
  const days: DayMark[] = Array.from({ length: 7 }, (_, index) => {
    const day = index + 1;
    if (day === weekday) {
      return 'today';
    }
    return day > weekday ? 'planned' : 'rest';
  });

  const greeting = profile?.display_name?.trim()
    ? `Olá, ${profile.display_name.trim()}`
    : strings.tabs.today;

  const dateLabel = data
    ? format(fromLocalDate(data.localDate), "EEEE, d 'de' MMMM", { locale: ptBR })
    : '';

  return (
    <Screen title={greeting} subtitle={dateLabel}>
      {today.isLoading ? (
        <View className="gap-4">
          <View className="h-40 rounded-md bg-surface-muted" />
          <View className="h-24 rounded-md bg-surface-muted" />
        </View>
      ) : !data?.program ? (
        <Card>
          <IconBadge name="calendar-blank-outline" size={48} />
          <Body className="font-bold text-xl">{strings.today.noPhaseTitle}</Body>
          <Muted>{strings.today.noPhaseBody}</Muted>
        </Card>
      ) : (
        <>
          <Card marked={Boolean(data.item?.workout)}>
            <View className="flex-row items-start gap-4">
              <IconBadge
                name={KIND_ICON[data.item?.kind ?? 'rest']}
                size={52}
                accent={Boolean(data.item?.workout)}
              />
              <View className="flex-1 gap-1">
                <SectionLabel>
                  {data.started
                    ? strings.today.weekOf
                        .replace('%s', String(data.weekNumber ?? 1))
                        .replace('%s', String(data.program.weeks))
                    : strings.today.startsOn.replace('%s', data.program.starts_on)}
                </SectionLabel>
                <Body className="font-bold text-2xl leading-7">
                  {data.item ? itemHeadline(data.item) : strings.today.noPhaseTitle}
                </Body>
                {data.item?.workout ? (
                  <Muted>{data.item.workout.name}</Muted>
                ) : null}
              </View>
            </View>

            {data.item ? (
              <View className="flex-row items-center gap-2 pt-1">
                <MaterialCommunityIcons
                  name="information-outline"
                  size={16}
                  color={colors.textMuted}
                />
                <Muted className="flex-1 text-[15px]">{itemDetail(data.item) ?? '-'}</Muted>
              </View>
            ) : null}

            <Button
              label={data.item?.workout ? strings.today.soon : strings.common.close}
              variant={data.item?.workout ? 'primary' : 'ghost'}
              disabled
              onPress={() => undefined}
            />
          </Card>

          <WeekStrip days={days} label={strings.today.week} />

          <View className="gap-3 rounded-md border border-border bg-surface p-5">
            <View className="flex-row items-baseline justify-between">
              <SectionLabel>{data.program.name}</SectionLabel>
              <View className="flex-row items-baseline gap-1">
                <Numeral className="text-lg">{Math.max(0, data.daysLeft ?? 0)}</Numeral>
                <Muted className="text-sm">dias</Muted>
              </View>
            </View>
            <AnimatedProgressBar
              progress={
                data.weekNumber && data.program.weeks ? data.weekNumber / data.program.weeks : 0
              }
              height={6}
              borderRadius={3}
              progressColor={colors.accent}
              trackColor={colors.surfaceMuted}
            />
          </View>
        </>
      )}
    </Screen>
  );
}
