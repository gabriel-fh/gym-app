import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Text, View } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DayStrip, type DayCell } from '@/components/ui/day-strip';
import { ExerciseThumb } from '@/components/ui/exercise-thumb';
import { IconBadge } from '@/components/ui/icon-badge';
import { Screen } from '@/components/ui/screen';
import { Body, Caption, Display, Headline, Label, Muted, Numeral } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { useToday, type TodayItem } from '@/features/today/use-today';
import { daysBetween, fromLocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

const KIND_ICON = {
  workout: 'dumbbell',
  active_recovery: 'walk',
  rest: 'sleep',
  assessment: 'clipboard-text-outline',
} as const;

const FOCUS_LABEL: Record<string, string> = {
  pull: 'Puxar',
  push: 'Empurrar',
  legs: 'Perna',
  core: 'Core',
};

/** One entrance for the screen, each block a beat behind the one above it. */
function enter(index: number) {
  return FadeInDown.duration(260)
    .delay(index * 70)
    .reduceMotion(ReduceMotion.System);
}

function headline(item: TodayItem): string {
  if (item.workout) {
    return `Treino ${item.workout.code}`;
  }

  return item.title ?? strings.today.restDay;
}

export default function TodayScreen() {
  const { session, profile } = useSession();
  const colors = useThemeColors();
  const today = useToday(session?.user.id);

  const data = today.data;
  const workout = data?.item?.workout ?? null;

  const days: DayCell[] =
    data?.week.map((day) => {
      // A day before the phase opens was never owed, so it is not a missed one.
      const inPhase = data.program ? day.date >= data.program.starts_on : false;

      if (day.date === data.localDate) {
        return { date: day.date, state: 'today' as const };
      }

      if (!inPhase || day.kind === 'rest') {
        return { date: day.date, state: 'rest' as const };
      }

      return {
        date: day.date,
        state: day.date < data.localDate ? ('missed' as const) : ('planned' as const),
      };
    }) ?? [];

  const trainingDays = data?.week.filter((day) => day.kind === 'workout').length ?? 0;

  const untilStart =
    data?.program && !data.started ? daysBetween(data.localDate, data.program.starts_on) : 0;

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
          <View className="h-64 rounded-lg bg-surface" />
          <View className="h-24 rounded-lg bg-surface" />
        </View>
      ) : !data?.program ? (
        <Card>
          <IconBadge name="calendar-blank-outline" size={52} />
          <Headline>{strings.today.noPhaseTitle}</Headline>
          <Muted>{strings.today.noPhaseBody}</Muted>
        </Card>
      ) : (
        <>
          <Animated.View entering={enter(0)}>
            <Card marked={Boolean(workout)}>
              {workout ? (
                <>
                  <View className="flex-row flex-wrap items-center gap-2">
                    {workout.focus.map((focus) => (
                      <View key={focus} className="rounded-full bg-surface-muted px-3 py-1.5">
                        <Caption className="text-text">{FOCUS_LABEL[focus] ?? focus}</Caption>
                      </View>
                    ))}
                  </View>

                  <View className="gap-1">
                    <Headline className="text-[26px] leading-8">
                      {data.item ? headline(data.item) : ''}
                    </Headline>
                    <Muted>{workout.name}</Muted>
                  </View>

                  <View className="flex-row items-center gap-5">
                    <View className="flex-row items-center gap-2">
                      <MaterialCommunityIcons
                        name="format-list-numbered"
                        size={17}
                        color={colors.textMuted}
                      />
                      <Caption>{`${workout.exercises.length} exercícios`}</Caption>
                    </View>
                    {workout.estimatedMinutes ? (
                      <View className="flex-row items-center gap-2">
                        <MaterialCommunityIcons
                          name="clock-outline"
                          size={17}
                          color={colors.textMuted}
                        />
                        <Caption>{`${workout.estimatedMinutes} min`}</Caption>
                      </View>
                    ) : null}
                  </View>

                  <View className="gap-3 pt-1">
                    {workout.exercises.slice(0, 4).map((exercise) => (
                      <View key={exercise.id} className="flex-row items-center gap-3">
                        <ExerciseThumb uri={exercise.imageUrl} label={exercise.name} size={52} />
                        <View className="flex-1 gap-0.5">
                          <Body className="font-medium" numberOfLines={1}>
                            {exercise.name}
                          </Body>
                          <Caption>{exercise.prescription}</Caption>
                        </View>
                      </View>
                    ))}

                    {workout.exercises.length > 4 ? (
                      <Caption className="pl-[64px]">
                        {`mais ${workout.exercises.length - 4}`}
                      </Caption>
                    ) : null}
                  </View>

                  <View className="gap-2 pt-2">
                    <Button
                      label={strings.today.start}
                      icon="play"
                      disabled
                      onPress={() => undefined}
                    />
                    <Caption className="text-center">{strings.today.soon}</Caption>
                  </View>
                </>
              ) : (
                <View className="flex-row items-center gap-4">
                  <IconBadge name={KIND_ICON[data.item?.kind ?? 'rest']} size={52} />
                  <View className="flex-1 gap-1">
                    <Headline>{data.item ? headline(data.item) : strings.today.restDay}</Headline>
                    {data.item?.notes ? <Caption>{data.item.notes}</Caption> : null}
                  </View>
                </View>
              )}
            </Card>
          </Animated.View>

          <Animated.View entering={enter(1)} className="gap-5">
            <View className="flex-row items-end justify-between">
              <View className="flex-row items-baseline gap-2">
                <Display>{0}</Display>
                <Text className="pb-1 font-bold text-[22px] text-text-muted">
                  {`/ ${trainingDays}`}
                </Text>
              </View>
              <Label className="pb-2">{strings.today.weekCount}</Label>
            </View>

            <DayStrip days={days} />
          </Animated.View>

          <Animated.View entering={enter(2)}>
            <View className="gap-3 rounded-lg bg-surface p-5">
              <View className="flex-row items-center justify-between gap-4">
                <Body className="flex-1 font-medium" numberOfLines={1}>
                  {data.program.name}
                </Body>
                {data.started && data.weekNumber ? (
                  <Caption>
                    {strings.today.weekOf
                      .replace('%s', String(data.weekNumber))
                      .replace('%s', String(data.program.weeks))}
                  </Caption>
                ) : null}
              </View>

              <View className="flex-row items-baseline gap-2">
                <Numeral className="text-[22px]">
                  {data.started ? Math.max(0, data.daysLeft ?? 0) : Math.max(0, untilStart)}
                </Numeral>
                <Muted className="text-[15px]">
                  {data.started ? strings.today.daysLeft : strings.today.untilStart}
                </Muted>
              </View>
            </View>
          </Animated.View>
        </>
      )}
    </Screen>
  );
}
