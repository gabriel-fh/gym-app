import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { ExerciseThumb } from '@/components/ui/exercise-thumb';
import { ValueStepper } from '@/components/ui/value-stepper';
import { Body, Caption, Headline, Label } from '@/components/ui/typography';
import { WorkoutBadge } from '@/components/ui/workout-badge';
import {
  currentExercise,
  DOUBLE_TAP_GUARD_MS,
  isSessionComplete,
  nextSet,
  progress,
} from '@/features/session/actions';
import { defaultValue, describeTarget, setsDone, type SessionExercise } from '@/features/session/model';
import { RestPanel } from '@/features/session/rest-panel';
import { useSessionStore } from '@/features/session/store';
import { formatClock } from '@/features/session/rest-timer';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

function unitOf(exercise: SessionExercise): string {
  return exercise.tracking === 'time' || exercise.tracking === 'max_time'
    ? strings.session.seconds
    : strings.session.reps;
}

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
    <View className="gap-4 rounded-lg bg-surface p-5">
      <Label>{strings.session.warmup}</Label>

      <View className="gap-2.5">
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

/** One line of the list below the fold: what is still owed, what is in, what was dropped. */
function ExerciseRow({
  exercise,
  onPress,
}: {
  exercise: SessionExercise;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  const done = setsDone(exercise);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={exercise.name}
      onPress={onPress}
      className="flex-row items-center gap-3.5 active:opacity-70"
    >
      <ExerciseThumb uri={exercise.imageUrl} label={exercise.name} size={44} />

      <View className="min-w-0 flex-1 gap-0.5">
        <Body numberOfLines={1} className={exercise.status === 'skipped' ? 'text-text-muted' : ''}>
          {exercise.name}
        </Body>
        <Caption numberOfLines={1}>
          {exercise.status === 'skipped'
            ? (exercise.skipReason ?? strings.session.skipped)
            : `${done} de ${exercise.target.sets ?? done} ${strings.session.sets}`}
        </Caption>
      </View>

      {exercise.status === 'done' ? (
        <MaterialCommunityIcons name="check" size={20} color={colors.success} />
      ) : null}
    </Pressable>
  );
}

export default function SessionScreen() {
  useKeepAwake();

  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const draft = useSessionStore((state) => state.draft);
  const store = useSessionStore();

  const exercise = draft ? currentExercise(draft) : null;
  const lastPress = useRef(0);

  /**
   * The stepper opens on what the phase asked for and reopens there after every set,
   * so the common case needs no adjustment. Resetting during render is what React asks
   * for here: an effect would render the old number for a frame first.
   */
  const setKey = exercise ? `${exercise.id}:${exercise.sets.length}` : 'none';
  const [key, setKey_] = useState(setKey);
  const [value, setValue] = useState(() => (exercise ? defaultValue(exercise) : 0));

  if (key !== setKey) {
    setKey_(setKey);
    setValue(exercise ? defaultValue(exercise) : 0);
  }

  const leave = () => {
    Alert.alert(strings.session.leaveTitle, strings.session.leaveBody, [
      { text: strings.session.leaveKeep, style: 'cancel' },
      { text: strings.session.leaveExit, onPress: () => router.back() },
    ]);
  };

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      leave();
      return true;
    });

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!draft) {
      router.replace('/');
    }
  }, [draft]);

  if (!draft) {
    return null;
  }

  const counts = progress(draft);
  const complete = isSessionComplete(draft);
  const resting = draft.rest.status === 'running';

  const pending = draft.exercises.filter(
    (entry) => entry.status === 'pending' && entry.id !== exercise?.id,
  );
  const settled = draft.exercises.filter((entry) => entry.status !== 'pending');

  const upcoming = exercise
    ? `${exercise.name}, ${strings.session.setOpen.replace('%s', String(nextSet(exercise).setNumber))}`
    : strings.session.restOverLast;

  const logSet = () => {
    const now = Date.now();
    if (now - lastPress.current < DOUBLE_TAP_GUARD_MS || !exercise) {
      return;
    }
    lastPress.current = now;

    void store.completeSet({ exerciseId: exercise.id, value });
  };

  const askSkip = () => {
    if (!exercise) return;

    Alert.alert(exercise.name, strings.session.skipReason, [
      { text: strings.common.cancel, style: 'cancel' },
      { text: 'Dor', onPress: () => void store.skip(exercise.id, 'Dor') },
      { text: 'Sem tempo', onPress: () => void store.skip(exercise.id, 'Sem tempo') },
      { text: strings.session.skip, onPress: () => void store.skip(exercise.id, null) },
    ]);
  };

  const finish = () => {
    void store
      .finish(complete ? 'completed' : 'partial', {
        effort: null,
        energy: null,
        sleep: null,
        notes: null,
      })
      .then(() => router.replace('/'));
  };

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top + 8 }}>
      <View className="flex-row items-center gap-3 px-5 pb-4">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.common.back}
          onPress={leave}
          className="h-11 w-11 items-center justify-center rounded-md active:opacity-60"
        >
          <MaterialCommunityIcons name="chevron-left" size={28} color={colors.text} />
        </Pressable>

        {draft.workoutCode ? <WorkoutBadge code={draft.workoutCode} size={32} today /> : null}

        <View className="min-w-0 flex-1">
          <Body numberOfLines={1} className="font-medium">
            {draft.workoutName ?? ''}
          </Body>
        </View>

        <Elapsed startedAt={draft.startedAt} />
      </View>

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}
      >
        <View className="gap-6 px-5">
          {!draft.warmupDone && draft.warmup.length > 0 ? (
            <Warmup lines={draft.warmup} onDone={store.finishWarmup} />
          ) : null}

          {resting ? (
            <RestPanel
              rest={draft.rest}
              upNext={upcoming}
              onAdjust={(delta) => void store.nudge(delta)}
              onSkip={() => void store.stopRest()}
            />
          ) : exercise ? (
            <View className="gap-5 rounded-lg bg-surface p-5">
              <View className="flex-row items-center gap-4">
                <ExerciseThumb uri={exercise.imageUrl} label={exercise.name} size={64} />

                <View className="min-w-0 flex-1 gap-0.5">
                  <Headline numberOfLines={2}>{exercise.name}</Headline>
                  <Caption>
                    {exercise.target.sets
                      ? strings.session.setOf
                          .replace('%s', String(nextSet(exercise).setNumber))
                          .replace('%s', String(exercise.target.sets))
                      : strings.session.setOpen.replace(
                          '%s',
                          String(nextSet(exercise).setNumber),
                        )}
                    {exercise.perSide
                      ? ` · ${nextSet(exercise).side === 'left' ? strings.session.left : strings.session.right}`
                      : ''}
                  </Caption>
                </View>
              </View>

              <View className="gap-1">
                <Caption>{`${strings.session.target}: ${describeTarget(exercise)}`}</Caption>
                {exercise.target.notes ? <Caption>{exercise.target.notes}</Caption> : null}
              </View>

              <ValueStepper
                value={value}
                onChange={setValue}
                unit={unitOf(exercise)}
                label={unitOf(exercise)}
              />

              <Button
                label={strings.session.logSet}
                icon="check-bold"
                onPress={logSet}
                testID="log-set"
              />

              <View className="flex-row items-center justify-between">
                <Button
                  label={strings.session.undo}
                  variant="ghost"
                  size="md"
                  fullWidth={false}
                  icon="undo"
                  onPress={() => void store.undo()}
                />
                <Button
                  label={strings.session.skip}
                  variant="ghost"
                  size="md"
                  fullWidth={false}
                  icon="debug-step-over"
                  onPress={askSkip}
                />
              </View>
            </View>
          ) : null}

          {complete ? (
            <Button label={strings.session.finishDay} icon="flag-checkered" onPress={finish} />
          ) : null}

          {pending.length > 0 ? (
            <View className="gap-3.5">
              <Label>{strings.session.pending}</Label>
              {pending.map((entry) => (
                <ExerciseRow
                  key={entry.id}
                  exercise={entry}
                  onPress={() => store.focus(entry.id)}
                />
              ))}
            </View>
          ) : null}

          {settled.length > 0 ? (
            <View className="gap-3.5">
              <Label>{strings.session.finished}</Label>
              {settled.map((entry) => (
                <ExerciseRow
                  key={entry.id}
                  exercise={entry}
                  onPress={() =>
                    entry.status === 'skipped' ? store.resume(entry.id) : store.focus(entry.id)
                  }
                />
              ))}
            </View>
          ) : null}

          <Caption className="text-center">
            {`${counts.setsDone} de ${counts.setsPlanned} ${strings.session.sets}`}
          </Caption>
        </View>
      </ScrollView>
    </View>
  );
}
