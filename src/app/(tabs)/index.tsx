import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DayStrip, type DayCell } from '@/components/ui/day-strip';
import { ExerciseThumb } from '@/components/ui/exercise-thumb';
import { IconBadge } from '@/components/ui/icon-badge';
import { Screen } from '@/components/ui/screen';
import { Body, Caption, Display, Headline, Label, Muted } from '@/components/ui/typography';
import { WorkoutBadge } from '@/components/ui/workout-badge';
import { useSession } from '@/features/auth/session-provider';
import { useToday, type WeekWorkout } from '@/features/today/use-today';
import { daysBetween, fromLocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

const KIND_ICON = {
  workout: 'dumbbell',
  active_recovery: 'walk',
  rest: 'sleep',
  assessment: 'clipboard-text-outline',
} as const;

/** One entrance for the screen, each block a beat behind the one above it. */
function enter(index: number) {
  return FadeInDown.duration(260)
    .delay(index * 70)
    .reduceMotion(ReduceMotion.System);
}

function WorkoutCard({ workout, isToday }: { workout: WeekWorkout; isToday: boolean }) {
  return (
    <View
      className={`w-56 gap-3 rounded-lg p-4 ${isToday ? 'bg-ink' : 'bg-surface'}`}
      accessibilityLabel={`Treino ${workout.code}, ${workout.name}`}
    >
      <View className="flex-row items-center justify-between">
        <WorkoutBadge code={workout.code} size={38} onInk={isToday} />
        {isToday ? (
          <Text className="font-bold text-[13px] text-accent">{strings.today.todayLabel}</Text>
        ) : null}
      </View>

      <Body
        className={`font-medium ${isToday ? 'text-on-ink' : 'text-text'}`}
        numberOfLines={2}
      >
        {workout.name}
      </Body>

      <Caption className={isToday ? 'text-on-ink-muted' : 'text-text-muted'}>
        {[
          workout.estimatedMinutes ? `${workout.estimatedMinutes} min` : null,
          `${workout.exerciseCount} ${strings.today.exercises}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Caption>
    </View>
  );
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
          <View className="h-28 rounded-lg bg-surface" />
          <View className="h-64 rounded-lg bg-surface" />
        </View>
      ) : !data?.program ? (
        <Card>
          <IconBadge name="calendar-blank-outline" size={52} />
          <Headline>{strings.today.noPhaseTitle}</Headline>
          <Muted>{strings.today.noPhaseBody}</Muted>
        </Card>
      ) : (
        <>
          <Animated.View entering={enter(0)} className="gap-5">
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

          {data.weekWorkouts.length > 0 ? (
            <Animated.View entering={enter(1)} className="gap-3">
              <Label>{strings.today.weekWorkouts}</Label>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 12, paddingRight: 20 }}
                className="-mx-5 px-5"
              >
                {data.weekWorkouts.map((entry) => (
                  <WorkoutCard
                    key={entry.id}
                    workout={entry}
                    isToday={entry.id === workout?.id}
                  />
                ))}
              </ScrollView>
            </Animated.View>
          ) : null}

          <Animated.View entering={enter(2)} className="gap-3">
            <Label>{strings.today.todayLabel}</Label>

            <Card tone="ink">
              {workout ? (
                <>
                  <View className="flex-row items-center gap-4">
                    <WorkoutBadge code={workout.code} size={48} onInk />
                    <View className="flex-1 gap-1">
                      <Headline className="text-on-ink">{workout.name}</Headline>
                      <Caption className="text-on-ink-muted">
                        {[
                          workout.estimatedMinutes ? `${workout.estimatedMinutes} min` : null,
                          `${workout.exercises.length} ${strings.today.exercises}`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Caption>
                    </View>
                  </View>

                  <View className="gap-3.5 pt-1">
                    {workout.exercises.slice(0, 3).map((exercise) => (
                      <View key={exercise.id} className="flex-row items-center gap-3.5">
                        <ExerciseThumb uri={exercise.imageUrl} label={exercise.name} size={50} />
                        <View className="flex-1 gap-0.5">
                          <Body className="font-medium text-on-ink" numberOfLines={1}>
                            {exercise.name}
                          </Body>
                          <Caption className="text-on-ink-muted">
                            {exercise.prescription}
                          </Caption>
                        </View>
                      </View>
                    ))}

                    {workout.exercises.length > 3 ? (
                      <Caption className="pl-[64px] text-on-ink-muted">
                        {`mais ${workout.exercises.length - 3}`}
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
                    <Caption className="text-center text-on-ink-muted">
                      {strings.today.soon}
                    </Caption>
                  </View>
                </>
              ) : (
                <View className="flex-row items-center gap-4">
                  <IconBadge name={KIND_ICON[data.item?.kind ?? 'rest']} size={50} onInk />
                  <View className="flex-1 gap-1">
                    <Headline className="text-on-ink">
                      {data.item?.title ?? strings.today.restDay}
                    </Headline>
                    {data.item?.notes ? (
                      <Caption className="text-on-ink-muted">{data.item.notes}</Caption>
                    ) : null}
                  </View>
                </View>
              )}
            </Card>
          </Animated.View>

          <Animated.View entering={enter(3)}>
            <View className="flex-row items-center justify-between gap-4 rounded-lg bg-surface px-5 py-4">
              <View className="flex-1 flex-row items-center gap-3">
                <MaterialCommunityIcons
                  name="flag-outline"
                  size={19}
                  color={colors.textMuted}
                />
                <Body className="flex-1 font-medium" numberOfLines={1}>
                  {data.program.name}
                </Body>
              </View>

              <Caption>
                {data.started
                  ? `${Math.max(0, data.daysLeft ?? 0)} ${strings.today.daysLeft}`
                  : `${Math.max(0, untilStart)} ${strings.today.untilStart}`}
              </Caption>
            </View>
          </Animated.View>
        </>
      )}
    </Screen>
  );
}
