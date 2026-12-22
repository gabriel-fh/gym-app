import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Body, Caption, Headline, Label } from '@/components/ui/typography';
import { WorkoutBadge } from '@/components/ui/workout-badge';
import { IssueSheet } from '@/features/issues/issue-sheet';
import { useNoteBug } from '@/features/bugs/use-note-bug';
import { queueIssue } from '@/features/issues/persist';
import { currentExercise, isSessionComplete, nextSet, progress } from '@/features/session/actions';
import { ExerciseBlock } from '@/features/session/exercise-block';
import { FinishSheet } from '@/features/session/finish-sheet';
import { RestPanel } from '@/features/session/rest-panel';
import { formatClock, formatMinutes } from '@/lib/duration';
import { REST_EXTEND_SECONDS } from '@/lib/notifications';
import { useSessionStore } from '@/features/session/store';
import { haptics } from '@/lib/haptics';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

/** The time the session has been running, as a clock in the header. */
function Elapsed({ startedAt }: { startedAt: string }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const seconds = Math.max(0, Math.round((now - new Date(startedAt).getTime()) / 1000));

  return (
    <Text
      style={{ fontSize: typeScale.body.size, fontVariant: ['tabular-nums'] }}
      className="font-medium text-text-muted"
    >
      {formatClock(seconds)}
    </Text>
  );
}

function Warmup({ lines, onDone }: { lines: readonly string[]; onDone: () => void }) {
  return (
    <View className="gap-3.5 rounded-lg bg-surface p-4">
      <Label>{strings.session.warmup}</Label>

      <View className="gap-2">
        {lines.map((line) => (
          <Body key={line}>{line}</Body>
        ))}
      </View>

      <Button
        label={strings.session.warmupDone}
        variant="secondary"
        size="md"
        icon="check"
        onPress={onDone}
      />
    </View>
  );
}

/**
 * The workout of the day, whole, the way a gym app shows it: every exercise on one
 * screen with its prescription and its rest, each one a block you open to work in.
 * The screen is a plan you walk down, not a wizard that decides where you are.
 */
export default function SessionScreen() {
  useKeepAwake();

  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const draft = useSessionStore((state) => state.draft);
  const ready = useSessionStore((state) => state.ready);
  const store = useSessionStore();
  const checkIn = useRef<BottomSheetModal>(null);
  const issueSheet = useRef<BottomSheetModal | null>(null);
  const noteBug = useNoteBug();
  const [minutes, setMinutes] = useState(0);

  // Only once the account is resolved: before that, a workout on the phone is not loaded yet.
  useEffect(() => {
    if (ready && !draft) {
      router.replace('/');
    }
  }, [ready, draft]);

  if (!draft) {
    return null;
  }

  const counts = progress(draft);
  // The rest running, wherever it started, stands at the top of the list in the large
  // count; the blocks below show only what each one asks for.
  const restOwner = draft.rest.status === 'running' ? draft.rest.exerciseId : null;
  const resting = draft.rest.status === 'running';
  const restingExercise = restOwner
    ? (draft.exercises.find((entry) => entry.id === restOwner) ?? null)
    : null;
  const upcoming = restingExercise?.status === 'pending' ? restingExercise : currentExercise(draft);
  const restingNext =
    upcoming && upcoming.status === 'pending'
      ? `${upcoming.name}, ${strings.session.setOpen
          .replace('%s', String(nextSet(upcoming).setNumber))
          .toLowerCase()}`
      : null;
  const complete = isSessionComplete(draft);
  // Read when the sheet opens, not on every render: the clock is not a pure value.
  const summary = `${counts.setsDone} de ${counts.setsPlanned} ${strings.session.sets} em ${formatMinutes(minutes)}`;

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top + 8 }}>
      <View className="flex-row items-center gap-3 px-5 pb-1">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.common.back}
          onPress={() => router.back()}
          className="-ml-2 h-11 w-11 items-center justify-center rounded-md active:opacity-60"
        >
          <MaterialCommunityIcons name="chevron-left" size={28} color={colors.text} />
        </Pressable>

        <View className="flex-1" />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.bugs.note}
          onPress={() => noteBug?.()}
          className="h-11 w-11 items-center justify-center rounded-md active:opacity-60"
        >
          <MaterialCommunityIcons name="bug-outline" size={21} color={colors.textMuted} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.issues.title}
          onPress={() => issueSheet.current?.present()}
          className="h-11 w-11 items-center justify-center rounded-md active:opacity-60"
        >
          <MaterialCommunityIcons name="flag-outline" size={21} color={colors.textMuted} />
        </Pressable>

        <Elapsed startedAt={draft.startedAt} />
      </View>

      <View className="flex-row items-center gap-3 px-5 pb-5">
        {draft.workoutCode ? <WorkoutBadge code={draft.workoutCode} size={40} today /> : null}

        <View className="min-w-0 flex-1 gap-0.5">
          <Headline numberOfLines={2}>{draft.workoutName ?? ''}</Headline>
          <Caption style={{ fontVariant: ['tabular-nums'] }}>
            {`${counts.setsDone} de ${counts.setsPlanned} ${strings.session.sets}`}
          </Caption>
        </View>
      </View>

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 20 }}
      >
        <View className="gap-3 px-5">
          {resting ? (
            <View className="rounded-lg bg-surface p-5">
              <RestPanel
                rest={draft.rest}
                next={restingNext}
                onExtend={() => void store.extend(REST_EXTEND_SECONDS, restingExercise?.id ?? null)}
                onSkip={() => void store.stopRest()}
                quiet
              />
            </View>
          ) : null}

          {!draft.warmupDone && draft.warmup.length > 0 ? (
            <Warmup lines={draft.warmup} onDone={store.finishWarmup} />
          ) : null}

          {[
            ...draft.exercises.filter((entry) => entry.status === 'pending'),
            ...draft.exercises.filter((entry) => entry.status !== 'pending'),
          ].map((exercise) => (
            <ExerciseBlock
              key={exercise.id}
              exercise={exercise}
              onOpen={() =>
                router.push({ pathname: '/exercise/[id]', params: { id: exercise.id } })
              }
              onToggle={() =>
                exercise.status === 'done'
                  ? store.resume(exercise.id)
                  : void store.markDone(exercise.id)
              }
              rest={resting ? { status: 'idle' } : draft.rest}
              onStartRest={() => {
                haptics.confirm();
                void store.logPlanned(exercise.id);
              }}
              onStopRest={() => void store.stopRest()}
            />
          ))}
        </View>
      </ScrollView>

      <View
        className="gap-3 rounded-t-lg bg-surface px-5 pt-4"
        style={{
          paddingBottom: insets.bottom + 14,
          // The one lifted thing on the screen, so it is allowed a shadow.
          elevation: 12,
          shadowColor: '#000',
          shadowOpacity: 0.1,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: -4 },
        }}
      >
        <Button
          label={strings.session.finishDay}
          icon="flag-checkered"
          onPress={() => {
            setMinutes(
              Math.max(0, Math.round((Date.now() - new Date(draft.startedAt).getTime()) / 60000)),
            );
            checkIn.current?.present();
          }}
        />
      </View>

      <FinishSheet
        ref={checkIn}
        summary={summary}
        onFinish={(values) =>
          void store.finish(complete ? 'completed' : 'partial', values).then(() => {
            haptics.confirm();
            router.replace('/');
          })
        }
      />

      <IssueSheet
        ref={issueSheet}
        onClose={() => issueSheet.current?.dismiss()}
        onReport={(input) =>
          queueIssue(
            {
              userId: draft.userId,
              programId: draft.programId,
              sessionId: draft.id,
              exerciseId: null,
              localDate: draft.localDate,
            },
            input,
          )
        }
      />
    </View>
  );
}
