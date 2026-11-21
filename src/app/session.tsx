import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { Alert, BackHandler, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Body, Caption, Headline, Label } from '@/components/ui/typography';
import { WorkoutBadge } from '@/components/ui/workout-badge';
import { currentExercise, isSessionComplete, nextSet, progress } from '@/features/session/actions';
import { ExerciseBlock } from '@/features/session/exercise-block';
import { RestBar } from '@/features/session/rest-bar';
import { formatClock } from '@/features/session/rest-timer';
import { useSessionStore } from '@/features/session/store';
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
  const store = useSessionStore();
  const [footer, setFooter] = useState(0);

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
  const upcoming = currentExercise(draft);

  const upNext = upcoming
    ? `${upcoming.name}, ${strings.session.setOpen.replace('%s', String(nextSet(upcoming).setNumber))}`
    : strings.session.restOverLast;

  const finish = () => {
    Alert.alert(strings.session.finishDay, strings.session.finishConfirm, [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: strings.session.finishDay,
        onPress: () =>
          void store
            .finish(complete ? 'completed' : 'partial', {
              effort: null,
              energy: null,
              sleep: null,
              notes: null,
            })
            .then(() => router.replace('/')),
      },
    ]);
  };

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top + 8 }}>
      <View className="flex-row items-center gap-3 px-5 pb-1">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.common.back}
          onPress={leave}
          className="-ml-2 h-11 w-11 items-center justify-center rounded-md active:opacity-60"
        >
          <MaterialCommunityIcons name="chevron-left" size={28} color={colors.text} />
        </Pressable>

        <View className="flex-1" />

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
        contentContainerStyle={{ paddingBottom: footer + 16 }}
      >
        <View className="gap-3 px-5">
          {!draft.warmupDone && draft.warmup.length > 0 ? (
            <Warmup lines={draft.warmup} onDone={store.finishWarmup} />
          ) : null}

          {draft.exercises.map((exercise) => (
            <ExerciseBlock
              key={exercise.id}
              exercise={exercise}
              onOpen={() => router.push(`/exercise/${exercise.id}`)}
              onToggle={() =>
                exercise.status === 'done'
                  ? store.resume(exercise.id)
                  : void store.markDone(exercise.id)
              }
              onStartRest={() => void store.restFor(exercise.id)}
            />
          ))}
        </View>
      </ScrollView>

      <View
        onLayout={(event) => setFooter(event.nativeEvent.layout.height)}
        className="gap-3 px-5 pt-2"
        style={{ paddingBottom: insets.bottom + 14 }}
      >
        <RestBar
          rest={draft.rest}
          upNext={upNext}
          onAdjust={(delta) => void store.nudge(delta)}
          onSkip={() => void store.stopRest()}
        />

        <Button label={strings.session.finishDay} icon="flag-checkered" onPress={finish} />
      </View>
    </View>
  );
}
