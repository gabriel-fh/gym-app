import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useNetInfo } from '@react-native-community/netinfo';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { router } from 'expo-router';
import { useEffect, useReducer, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DayStrip, type DayCell } from '@/components/ui/day-strip';
import { IconBadge } from '@/components/ui/icon-badge';
import { Screen } from '@/components/ui/screen';
import { Body, Caption, Headline, Label, Muted } from '@/components/ui/typography';
import { WorkoutBadge } from '@/components/ui/workout-badge';
import { useSession } from '@/features/auth/session-provider';
import { weeksWord } from '@/features/phase/label';
import { skipWorkout } from '@/features/phase/skip';
import { useProposed } from '@/features/phase/use-proposed';
import {
  loadSessionDraft,
  prefetchPrescriptions,
  PrescriptionUnavailableError,
} from '@/features/session/load-workout';
import { useSessionStore } from '@/features/session/store';
import { parseSettings } from '@/features/settings/settings';
import { useNotificationPrompt } from '@/features/settings/use-notification-prompt';
import { useImagesReady } from '@/features/exercises/exercise-image';
import { prefetchExerciseImages } from '@/features/exercises/prefetch-images';
import { ExerciseRow } from '@/features/today/exercise-row';
import { TodaySkeleton } from '@/features/today/today-skeleton';
import { useToday, type WeekWorkout } from '@/features/today/use-today';
import { formatMinutes } from '@/lib/duration';
import { addDays, daysBetween, fromLocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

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

/** Um dia é dia, não dias: a tela mostra esse número todo dia antes de a fase começar. */
function countdown(days: number, started: boolean): string {
  const word = started
    ? days === 1
      ? strings.today.dayLeft
      : strings.today.daysLeft
    : days === 1
      ? strings.today.untilStartOne
      : strings.today.untilStart;

  return `${days} ${word}`;
}

function meta(minutes: number | null, count: number): string {
  return [minutes ? formatMinutes(minutes) : null, `${count} ${strings.today.exercises}`]
    .filter(Boolean)
    .join(' · ');
}

/**
 * One workout of the week, in the carousel. The day's workout wears the ember letter
 * and the others a quiet tile, so the eye finds today without reading.
 */
function openWorkout(id: string, date: string | null) {
  router.push({ pathname: '/workout/[id]', params: date ? { id, date } : { id } });
}

/** "Hoje", "Amanhã", "Em 3 dias", or nothing when the phase does not come back to it. */
function whenOf(upcoming: string | null, today: string): string | null {
  if (!upcoming) {
    return null;
  }

  const days = daysBetween(today, upcoming);

  if (days === null || days < 0) {
    return null;
  }

  if (days === 0) {
    return strings.today.todayLabel;
  }

  return days === 1
    ? strings.today.cardTomorrow
    : strings.today.cardInDays.replace('%s', String(days));
}

function WorkoutCard({
  workout,
  isNext,
  today,
  open,
  busy,
  onStart,
}: {
  workout: WeekWorkout;
  /** The one the sequence is on now: the day's own, or the next after the day's is in. */
  isNext: boolean;
  today: string;
  /** A workout of today is already open: the card leads to it instead of starting it. */
  open: boolean;
  busy: boolean;
  onStart: () => void;
}) {
  const colors = useThemeColors();
  const when = whenOf(workout.upcoming, today);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={strings.today.openWorkout.replace(
        '%s',
        `${workout.code}, ${workout.name}`,
      )}
      onPress={() => openWorkout(workout.id, workout.upcoming)}
      className="w-52 gap-3 rounded-lg bg-surface p-4 active:opacity-70"
    >
      <View className="flex-row items-center justify-between gap-2">
        <WorkoutBadge code={workout.code} size={34} today={isNext} />
        {when ? (
          <Caption numberOfLines={1} className={isNext ? 'text-text' : ''}>
            {when}
          </Caption>
        ) : null}
      </View>

      <Body className="font-medium" numberOfLines={2}>
        {workout.name}
      </Body>

      {/* The row keeps its height on every card, so one card carrying the start
          does not stand taller than the rest of the strip. */}
      <View className="h-8 flex-row items-center justify-between gap-2">
        <Caption numberOfLines={1} className="flex-1">
          {isNext && !workout.startsToday
            ? strings.today.cardNext
            : meta(workout.estimatedMinutes, workout.exerciseCount)}
        </Caption>

        {workout.startsToday ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={open ? strings.today.seeWorkout : strings.today.start}
            onPress={onStart}
            disabled={busy}
            className="h-8 w-8 items-center justify-center rounded-md bg-accent-fill active:opacity-85"
          >
            {busy ? (
              <ActivityIndicator size="small" color={colors.onAccent} />
            ) : (
              <MaterialCommunityIcons
                name={open ? 'chevron-right' : 'play'}
                size={18}
                color={colors.onAccent}
              />
            )}
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

/** "terça-feira, 01/12": the day a carried workout was planned for. */
function plannedDay(date: string): string {
  return format(fromLocalDate(date), "EEEE', 'dd/MM", { locale: ptBR });
}

/** "amanhã", or the weekday and date when it is further out. */
function whenNext(date: string, today: string): string {
  if (date === addDays(today, 1)) {
    return strings.today.tomorrow;
  }

  return format(fromLocalDate(date), 'EEEE, d/MM', { locale: ptBR });
}

export default function TodayScreen() {
  const { session, profile } = useSession();

  useNotificationPrompt();

  const colors = useThemeColors();
  const today = useToday(session?.user.id);
  const proposed = useProposed(session?.user.id);
  const draft = useSessionStore((state) => state.draft);
  const startSession = useSessionStore((state) => state.start);
  const sessionReady = useSessionStore((state) => state.ready);
  const finishSession = useSessionStore((state) => state.finish);
  const [starting, setStarting] = useState(false);
  // A skip waits in the phone's queue, which the plan is read with on every render.
  const [, refresh] = useReducer((count: number) => count + 1, 0);

  const data = today.data;
  const workout = data?.item?.workout ?? null;
  const net = useNetInfo();
  const offline = net.isConnected === false || net.isInternetReachable === false;
  const userId = session?.user.id;
  const weekIds = data?.weekWorkouts.map((entry) => entry.id).join(',') ?? '';

  // Every workout of the week is saved on the phone while there is a network, so the
  // one that starts in a gym without signal is already here.
  useEffect(() => {
    if (userId && weekIds && !offline) {
      prefetchPrescriptions(userId, weekIds.split(','));
    }
  }, [userId, weekIds, offline]);

  // Today's pictures first, then the rest of the week's, all within the limit.
  const imagePaths = [
    ...(workout?.exercises ?? []),
    ...(data?.weekWorkouts.flatMap((entry) => entry.exercises) ?? []),
  ]
    .map((exercise) => exercise.imagePath ?? '')
    .join(',');

  const imagesReady = useImagesReady();

  useEffect(() => {
    if (imagePaths && !offline && imagesReady) {
      prefetchExerciseImages(imagePaths.split(','));
    }
  }, [imagePaths, offline, imagesReady]);

  // What each day of the week asked for and what came of it. A day outside the phase was
  // never owed, so it is not a missed one; a day trained is trained, whatever it asked.
  const days: DayCell[] =
    data?.week.map((day) => {
      const state: DayCell['state'] =
        day.date === data.localDate
          ? 'today'
          : day.done
            ? 'done'
            : !day.inPhase || day.kind !== 'workout'
              ? 'rest'
              : day.date < data.localDate
                ? 'missed'
                : 'planned';

      return { date: day.date, state, code: day.code, done: day.done };
    }) ?? [];

  const untilStart =
    data?.program && !data.started ? daysBetween(data.localDate, data.program.starts_on) : 0;

  // A draft from an earlier day is not today's workout: it has to be settled first.
  const open = draft && data ? draft.localDate === data.localDate : false;
  const stale = draft && data ? draft.localDate !== data.localDate : false;

  const skip = () => {
    const occurrence = workout?.occurrence;
    if (!session || !data?.program || !workout || !occurrence) {
      return;
    }

    const programId = data.program.id;
    Alert.alert(
      strings.today.skipTitle.replace('%s', workout.code),
      strings.today.skipBody.replace('%s', format(fromLocalDate(occurrence.date), 'dd/MM')),
      [
        { text: strings.common.cancel, style: 'cancel' },
        {
          text: strings.today.skipConfirm,
          style: 'destructive',
          onPress: () => {
            skipWorkout({ userId: session.user.id, programId, date: occurrence.date });
            refresh();
          },
        },
      ],
    );
  };

  const carried =
    workout && data && workout.occurrence.date < data.localDate ? workout.occurrence.date : null;
  const begin = async (programWorkoutId: string) => {
    // Until the account is confirmed, the workout saved on the phone is not loaded yet.
    if (!session || !data?.program || !sessionReady) {
      return;
    }

    if (stale && draft) {
      Alert.alert(strings.today.staleTitle, strings.today.staleBody, [
        { text: strings.common.cancel, style: 'cancel' },
        {
          text: strings.today.stalePartial,
          onPress: () =>
            void finishSession('partial', {
              effort: null,
              energy: null,
              sleep: null,
              notes: null,
            }),
        },
        {
          text: strings.today.staleDiscard,
          style: 'destructive',
          onPress: () => void useSessionStore.getState().discard(),
        },
      ]);
      return;
    }

    if (open) {
      router.push('/session');
      return;
    }

    setStarting(true);

    try {
      // The card of the week can start the day's workout too, so its letter and name are
      // read from the one being started, not from the day's.
      const started =
        workout?.id === programWorkoutId
          ? workout
          : (data.weekWorkouts.find((entry) => entry.id === programWorkoutId) ?? null);

      const next = await loadSessionDraft({
        userId: session.user.id,
        programId: data.program.id,
        programWorkoutId,
        workoutCode: started?.code ?? null,
        workoutName: started?.name ?? null,
        localDate: data.localDate,
        weekNumber: workout?.occurrence.weekNumber ?? data.weekNumber,
        occurrenceDate: null,
      });

      // Refused when a workout turned up while this one was being built: that one is
      // resumed instead, and nothing is written over it.
      startSession(next, parseSettings(profile?.settings).restSound);
      if (useSessionStore.getState().draft) {
        router.push('/session');
      }
    } catch (error) {
      Alert.alert(
        strings.errors.title,
        error instanceof PrescriptionUnavailableError
          ? strings.today.startOffline
          : strings.errors.unexpected,
      );
    } finally {
      setStarting(false);
    }
  };

  const date = data ? fromLocalDate(data.localDate) : null;
  const weekday = date ? format(date, 'EEEE', { locale: ptBR }) : '';

  return (
    <Screen
      title={weekday ? weekday.charAt(0).toUpperCase() + weekday.slice(1) : strings.tabs.today}
      subtitle={date ? format(date, "d 'de' MMMM", { locale: ptBR }) : undefined}
      headerRight={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.calendar.open}
          onPress={() => router.push('/calendar')}
          className="-mr-2.5 -mt-1.5 h-11 w-11 items-center justify-center rounded-md active:opacity-60"
        >
          <MaterialCommunityIcons name="calendar-month-outline" size={25} color={colors.text} />
        </Pressable>
      }
    >
      {proposed.data ? (
        <Card
          onPress={() =>
            router.push({ pathname: '/phase', params: { id: proposed.data?.id ?? '' } })
          }
          accessibilityLabel={strings.phase.proposed}
        >
          <View className="gap-1">
            <Label className="text-accent">{strings.phase.proposed}</Label>
            <Headline numberOfLines={2}>{proposed.data.name}</Headline>
            <Muted>
              {strings.phase.proposedRange
                .replace('%s', String(proposed.data.number))
                .replace('%s', weeksWord(proposed.data.weeks))
                .replace('%s', format(fromLocalDate(proposed.data.startsOn), 'dd/MM'))
                .replace('%s', format(fromLocalDate(proposed.data.endsOn), 'dd/MM'))}
            </Muted>
          </View>
        </Card>
      ) : null}

      {data && (offline || today.isError) ? (
        <Caption>
          {strings.today.cached.replace('%s', format(new Date(today.dataUpdatedAt), 'HH:mm'))}
        </Caption>
      ) : null}

      {today.isLoading ? (
        <TodaySkeleton />
      ) : !data && (offline || today.fetchStatus === 'paused') ? (
        <Card>
          <IconBadge name="cloud-off-outline" size={52} />
          <Headline>{strings.today.offlineTitle}</Headline>
          <Muted>{strings.today.offlineBody}</Muted>
        </Card>
      ) : !data && today.isError ? (
        <Card>
          <IconBadge name="alert-circle-outline" size={52} />
          <Headline>{strings.today.errorTitle}</Headline>
          <Muted>{strings.today.errorBody}</Muted>
          <Button
            label={strings.today.retry}
            icon="refresh"
            variant="secondary"
            onPress={() => void today.refetch()}
          />
        </Card>
      ) : !data?.program ? (
        <Card>
          <IconBadge name="calendar-blank-outline" size={52} />
          <Headline>{strings.today.noPhaseTitle}</Headline>
          <Muted>{strings.today.noPhaseBody}</Muted>
        </Card>
      ) : (
        <>
          <Animated.View entering={enter(0)} className="gap-4">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={strings.phase.open}
              onPress={() => router.push('/phase')}
              className="flex-row items-baseline justify-between active:opacity-70"
            >
              <Label className="text-text">
                {strings.today.weekOf
                  .replace('%s', String(data.weekNumber ?? 1))
                  .replace('%s', String(data.program.weeks))}
              </Label>
              <Caption style={{ fontVariant: ['tabular-nums'] }}>
                {strings.today.weekCount
                  .replace('%s', String(data.weekDone))
                  .replace('%s', String(data.weekPlanned))}
              </Caption>
            </Pressable>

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
                {data.weekWorkouts.map((entry, index) => (
                  <WorkoutCard
                    key={entry.id}
                    workout={entry}
                    // The strip is sorted by what comes up next, so the lead card is it.
                    isNext={index === 0 && entry.upcoming !== null}
                    today={data.localDate}
                    open={open}
                    busy={starting || !sessionReady}
                    onStart={() => void begin(entry.id)}
                  />
                ))}
              </ScrollView>
            </Animated.View>
          ) : null}

          <Animated.View entering={enter(2)} className="gap-3">
            <Label>{strings.today.todayWorkout}</Label>

            <Card>
              {workout ? (
                <>
                  <View className="flex-row items-center gap-4">
                    <WorkoutBadge code={workout.code} size={46} today />
                    <View className="flex-1 gap-0.5">
                      <Headline numberOfLines={2}>{workout.name}</Headline>
                      <Caption>{meta(workout.estimatedMinutes, workout.exercises.length)}</Caption>
                      {carried ? (
                        <Caption className="text-text">
                          {strings.today.carried.replace('%s', plannedDay(carried))}
                        </Caption>
                      ) : null}
                    </View>
                  </View>

                  <View className="gap-4">
                    {workout.exercises.slice(0, 3).map((exercise) => (
                      <ExerciseRow
                        key={exercise.id}
                        exercise={exercise}
                        workoutId={workout.id}
                        // A carried workout keeps the prescription of the week it was planned in.
                        date={workout.occurrence.date}
                      />
                    ))}

                    {workout.exercises.length > 3 ? (
                      <Caption className="pl-[62px]">
                        {strings.today.more.replace('%s', String(workout.exercises.length - 3))}
                      </Caption>
                    ) : null}
                  </View>

                  <View className="pt-1">
                    <Button
                      label={open ? strings.today.resume : strings.today.start}
                      icon="play"
                      loading={starting || !sessionReady}
                      onPress={() => void begin(workout.id)}
                    />
                    {open ? null : (
                      <Button
                        label={strings.today.skip}
                        variant="ghost"
                        size="md"
                        fullWidth
                        onPress={skip}
                      />
                    )}
                  </View>
                </>
              ) : !data.inPhase ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/phase')}
                  className="flex-row items-center gap-4 active:opacity-70"
                >
                  <IconBadge name="flag-outline" size={46} />
                  <View className="flex-1 gap-0.5">
                    <Headline>
                      {data.started ? strings.today.phaseOverTitle : strings.today.notStartedTitle}
                    </Headline>
                    <Caption>
                      {data.started
                        ? strings.today.phaseOverBody
                        : strings.today.notStartedBody.replace(
                            '%s',
                            format(fromLocalDate(data.program.starts_on), 'dd/MM'),
                          )}
                    </Caption>
                  </View>
                </Pressable>
              ) : (
                <>
                  <View className="flex-row items-center gap-4">
                    <IconBadge
                      name={data.doneToday ? 'check' : KIND_ICON[data.item?.kind ?? 'rest']}
                      size={46}
                    />
                    <View className="flex-1 gap-0.5">
                      <Headline>
                        {data.doneToday
                          ? strings.today.doneTitle
                          : (data.item?.title ?? strings.today.restDay)}
                      </Headline>
                      {data.doneToday ? (
                        <Caption>{strings.today.doneBody}</Caption>
                      ) : data.item?.notes ? (
                        <Caption>{data.item.notes}</Caption>
                      ) : null}
                    </View>
                  </View>

                  {/* A day off still says what comes next, and opens it. */}
                  {data.next ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={strings.today.openWorkout.replace(
                        '%s',
                        `${data.next.workout.code}, ${data.next.workout.name}`,
                      )}
                      onPress={() => data.next && openWorkout(data.next.workout.id, data.next.date)}
                      className="gap-3 rounded-md bg-surface-muted p-4 active:opacity-70"
                    >
                      <Caption>
                        {strings.today.next.replace('%s', whenNext(data.next.date, data.localDate))}
                      </Caption>
                      <View className="flex-row items-center gap-3.5">
                        <WorkoutBadge code={data.next.workout.code} size={38} />
                        <View className="flex-1 gap-0.5">
                          <Body className="font-medium" numberOfLines={2}>
                            {data.next.workout.name}
                          </Body>
                          <Caption>
                            {meta(
                              data.next.workout.estimatedMinutes,
                              data.next.workout.exerciseCount,
                            )}
                          </Caption>
                        </View>
                        <MaterialCommunityIcons
                          name="chevron-right"
                          size={22}
                          color={colors.textMuted}
                        />
                      </View>
                    </Pressable>
                  ) : null}
                </>
              )}
            </Card>
          </Animated.View>

          <Animated.View entering={enter(3)}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={strings.phase.open}
              onPress={() => router.push('/phase')}
              className="flex-row items-center justify-between gap-4 rounded-lg bg-surface px-5 py-4 active:opacity-70"
            >
              <View className="flex-1 flex-row items-center gap-3">
                <MaterialCommunityIcons name="flag-outline" size={18} color={colors.textMuted} />
                <Body className="flex-1" numberOfLines={1}>
                  {data.program.name}
                </Body>
              </View>

              <Text
                style={{ fontVariant: ['tabular-nums'], fontSize: typeScale.caption.size }}
                className="font-medium text-text-muted"
              >
                {countdown(
                  data.started ? Math.max(0, data.daysLeft ?? 0) : Math.max(0, untilStart),
                  data.started,
                )}
              </Text>

              <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} />
            </Pressable>
          </Animated.View>
        </>
      )}
    </Screen>
  );
}
