import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Body, Headline, Label, Muted } from '@/components/ui/typography';
import { WorkoutBadge } from '@/components/ui/workout-badge';
import { IssueSheet } from '@/features/issues/issue-sheet';
import { useNoteBug } from '@/features/bugs/use-note-bug';
import { queueIssue } from '@/features/issues/persist';
import { isSessionComplete, nextSet, progress, sectionsOf } from '@/features/session/actions';
import { CurrentExercise, NextExercise } from '@/features/session/exercise-block';
import { FinishSheet } from '@/features/session/finish-sheet';
import type { SessionExercise } from '@/features/session/model';
import { RestPanel } from '@/features/session/rest-panel';
import { SettledExercises } from '@/features/session/settled-exercises';
import { formatClock, formatMinutes } from '@/lib/duration';
import { REST_EXTEND_SECONDS } from '@/lib/notifications';
import { useSessionStore } from '@/features/session/store';
import { haptics } from '@/lib/haptics';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

/** A tap this soon after the list moved was aimed at the exercise that stood there before. */
const STRAY_MS = 400;

/** The time the session has been running, as a clock in the header. */
function Elapsed({ startedAt }: { startedAt: string }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const seconds = Math.max(0, Math.round((now - new Date(startedAt).getTime()) / 1000));

  return (
    <Headline accessibilityRole="timer" style={{ fontVariant: ['tabular-nums'] }}>
      {formatClock(seconds)}
    </Headline>
  );
}

function Warmup({ lines, onDone }: { lines: readonly string[]; onDone: () => void }) {
  return (
    <Card>
      <Label>{strings.session.warmup}</Label>

      <View className="gap-2">
        {lines.map((line) => (
          <Body key={line}>{line}</Body>
        ))}
      </View>

      <View className="flex-row justify-end">
        <Button
          label={strings.session.warmupDone}
          variant="secondary"
          fullWidth={false}
          onPress={onDone}
        />
      </View>
    </Card>
  );
}

/**
 * The workout of the day, whole: what is settled as loose lines, the exercise in hand as
 * the large card, the rest of the phase under it. It is a plan you walk down and not a
 * wizard, so any exercise can be opened, logged or marked at any moment.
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
  const movedAt = useRef(0);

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
  const { settled, current, next } = sectionsOf(draft);
  const { rest } = draft;
  const resting = rest.status === 'running';
  const restingNext = current
    ? `${current.name}, ${strings.session.setOpen
        .replace('%s', String(nextSet(current).setNumber))
        .toLowerCase()}`
    : null;

  const open = (exercise: SessionExercise) =>
    router.push({ pathname: '/exercise/[id]', params: { id: exercise.id } });
  // A set in or an exercise marked puts another card under the finger, and the second half of
  // a double tap would log a set of it.
  const settle = (act: () => void) => {
    if (Date.now() - movedAt.current < STRAY_MS) {
      return;
    }
    movedAt.current = Date.now();
    act();
  };
  const toggle = (exercise: SessionExercise) =>
    settle(() =>
      exercise.status === 'done' ? store.resume(exercise.id) : void store.markDone(exercise.id),
    );
  const log = (exercise: SessionExercise) =>
    settle(() => {
      haptics.confirm();
      void store.logPlanned(exercise.id);
    });

  const complete = isSessionComplete(draft);
  // Read when the sheet opens, not on every render: the clock is not a pure value.
  const summary = `${counts.setsDone} de ${counts.setsPlanned} ${strings.session.sets} em ${formatMinutes(minutes)}`;

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top + 8 }}>
      <View className="flex-row items-center px-5">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.common.back}
          onPress={() => router.back()}
          className="-ml-4 h-14 w-14 items-center justify-center rounded-md active:opacity-60"
        >
          <MaterialCommunityIcons name="chevron-left" size={28} color={colors.text} />
        </Pressable>

        <View className="flex-1" />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.bugs.note}
          onPress={() => noteBug?.()}
          className="h-14 w-14 items-center justify-center rounded-md active:opacity-60"
        >
          <MaterialCommunityIcons name="bug-outline" size={22} color={colors.textMuted} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.issues.title}
          onPress={() => issueSheet.current?.present()}
          className="-mr-4 h-14 w-14 items-center justify-center rounded-md active:opacity-60"
        >
          <MaterialCommunityIcons name="flag-outline" size={22} color={colors.textMuted} />
        </Pressable>
      </View>

      <View className="flex-row items-center gap-3.5 px-5 pb-3 pt-1">
        {draft.workoutCode ? <WorkoutBadge code={draft.workoutCode} size={48} today /> : null}

        <View className="min-w-0 flex-1">
          <Headline numberOfLines={2}>{draft.workoutName ?? ''}</Headline>
          <Muted style={{ fontVariant: ['tabular-nums'] }}>
            {strings.session.setsProgress
              .replace('%s', String(counts.setsDone))
              .replace('%s', String(counts.setsPlanned))}
          </Muted>
        </View>

        <Elapsed startedAt={draft.startedAt} />
      </View>

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20 }}
      >
        <SettledExercises exercises={settled} onOpen={open} onToggle={toggle} onRest={log} />

        <View className={`gap-3 ${settled.length > 0 ? 'pt-2' : ''}`}>
          {resting ? (
            <Card>
              <RestPanel
                rest={rest}
                next={restingNext}
                onExtend={() => void store.extend(REST_EXTEND_SECONDS, rest.exerciseId)}
                onSkip={() => void store.stopRest()}
                quiet
              />
            </Card>
          ) : null}

          {!draft.warmupDone && draft.warmup.length > 0 ? (
            <Warmup lines={draft.warmup} onDone={store.finishWarmup} />
          ) : null}

          {current ? (
            <CurrentExercise
              key={current.id}
              exercise={current}
              onOpen={() => open(current)}
              onToggle={() => toggle(current)}
              onLog={() => log(current)}
            />
          ) : null}

          {next.map((exercise) => (
            <NextExercise
              key={exercise.id}
              exercise={exercise}
              onOpen={() => open(exercise)}
              onToggle={() => toggle(exercise)}
              onLog={() => log(exercise)}
            />
          ))}
        </View>
      </ScrollView>

      <View
        className="rounded-t-lg bg-surface px-5 pt-3.5"
        style={{ paddingBottom: insets.bottom + 14 }}
      >
        <Button
          label={strings.session.finishDay}
          variant={complete ? 'primary' : 'secondary'}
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
