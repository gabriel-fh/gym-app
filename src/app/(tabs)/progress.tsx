import { format } from 'date-fns';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AnimatedProgressBar } from '@/components/ui/reacticx/organisms/progress';
import { BlockHeader } from '@/components/ui/block-header';
import { DayStrip } from '@/components/ui/day-strip';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { Segments } from '@/components/ui/segments';
import { Body } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { BodyPhotos } from '@/features/focus/body-photos';
import { EnergyFocus } from '@/features/focus/energy-focus';
import { BarReps } from '@/features/progress/bar-reps';
import { HeadroomList } from '@/features/progress/headroom-list';
import { LadderBlocks } from '@/features/progress/ladder-blocks';
import { LoadFailed } from '@/features/progress/load-failed';
import { ProgressSkeleton } from '@/features/progress/progress-skeleton';
import { shortLabels } from '@/features/progress/model';
import { useProgress } from '@/features/progress/use-progress';
import { WeightChart } from '@/features/progress/weight-chart';
import { isWaiting } from '@/lib/is-waiting';
import { fromLocalDate, localDateToday } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

const UNIT = {
  reps: strings.assessment.unitReps,
  seconds: strings.assessment.unitSeconds,
} as const;

/** The name a lifter says out loud, falling back to the item label cut at the qualifier. */
function ladderName(itemKey: string, label: string): string {
  return strings.progress.axisNames[itemKey] ?? shortLabels([label])[0];
}

/** A block that moved to a screen of its own, and the way back into it. */
function Link({ title, hint, onPress }: { title: string; hint: string; onPress: () => void }) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      onPress={onPress}
      className="min-h-[50px] flex-row items-center gap-3 px-4 active:opacity-70"
    >
      <Body className="min-w-0 flex-1">{title}</Body>

      <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
    </Pressable>
  );
}

/** Where the phase stands, where to go up next, and what the numbers have done so far. */
function BodyFocus() {
  const { session } = useSession();
  const colors = useThemeColors();
  const progress = useProgress(session?.user.id);

  const [workout, setWorkout] = useState<string>('');

  const data = progress.data;

  if (!data) {
    return isWaiting(progress) ? (
      <ProgressSkeleton />
    ) : (
      <LoadFailed message={strings.progress.loadFailed} onRetry={() => void progress.refetch()} />
    );
  }

  if (!data.phase) {
    return (
      <EmptyState title={strings.progress.empty} body={strings.progress.emptyBody} items={[]} />
    );
  }

  const { phase, standing, ladder, weights, bars, headroom, planned, done } = data;
  const notStarted = localDateToday() < phase.startsOn;

  const status =
    standing.behind === 0
      ? strings.progress.onTrack
      : standing.behind === 1
        ? strings.progress.missingOne
        : strings.progress.missingMany.replace('%s', String(standing.behind));

  return (
    <>
      <View className="gap-3">
        <BlockHeader
          title={status}
          hint={
            notStarted
              ? strings.progress.phaseStarts.replace(
                  '%s',
                  format(fromLocalDate(phase.startsOn), 'dd/MM'),
                )
              : strings.progress.statusHint
          }
        />

        <DayStrip days={data.days} />

        <View className="gap-2.5 pt-1.5">
          <View className="flex-row items-baseline justify-between gap-3">
            <Body className="min-w-0 flex-1 font-medium">{phase.name}</Body>
            <Body style={{ fontVariant: ['tabular-nums'] }} className="text-text-muted">
              {strings.progress.weekResult
                .replace('%s', String(done))
                .replace('%s', String(planned))}
            </Body>
          </View>

          <AnimatedProgressBar
            progress={planned > 0 ? Math.min(1, done / planned) : 0}
            height={8}
            borderRadius={4}
            progressColor={colors.text}
            trackColor={colors.surfaceMuted}
          />
        </View>
      </View>

      <HeadroomList workouts={headroom} selected={workout} onSelect={setWorkout} />

      <View className="gap-7 rounded-lg bg-surface p-4">
        {ladder ? (
          <View className="gap-3">
            <BlockHeader
              title={ladderName(ladder.itemKey, ladder.label)}
              hint={`${(ladder.fromTest
                ? strings.progress.ladderFromTest
                : strings.progress.ladderBest
              )
                .replace('%s', String(ladder.current))
                .replace('%s', UNIT[ladder.unit])}${
                ladder.next === null
                  ? ` ${strings.progress.ladderDone}`
                  : ` ${strings.progress.ladderStep
                      .replace('%s', String(ladder.next - ladder.current))
                      .replace('%s', String(ladder.next))}`
              }`}
            />

            <LadderBlocks rungs={ladder.rungs} done={ladder.current} next={ladder.next} />
          </View>
        ) : null}

        <View className="gap-5">
          <BlockHeader
            title={strings.progress.barReps}
            hint={bars.length > 0 ? strings.progress.barRepsHint : strings.progress.barRepsEmpty}
          />

          {bars.length > 0 ? <BarReps sessions={bars} /> : null}
        </View>
      </View>

      {weights.length > 0 ? (
        <View className="gap-3 rounded-lg bg-surface p-4">
          <BlockHeader
            title={strings.progress.weight}
            hint={weights.length < 2 ? strings.progress.weightNeedTwo : strings.progress.weightHint}
          />

          <WeightChart weights={weights} />
        </View>
      ) : null}

      {session ? <BodyPhotos userId={session.user.id} /> : null}

      <View className="-mt-2">
        <Link
          title={strings.progress.records}
          hint={strings.progress.recordsHint}
          onPress={() => router.push('/records')}
        />
        <Link
          title={strings.progress.phases}
          hint={strings.progress.phasesHint}
          onPress={() => router.push('/phases')}
        />
      </View>
    </>
  );
}

const FOCUSES = [
  { value: 'body', label: strings.focus.body },
  { value: 'energy', label: strings.focus.energy },
] as const;

export default function ProgressScreen() {
  const { session } = useSession();
  const [focus, setFocus] = useState<'body' | 'energy'>('body');

  return (
    <Screen title={strings.tabs.progress}>
      <Segments options={FOCUSES} selected={focus} onSelect={setFocus} />
      {focus === 'body' || !session ? <BodyFocus /> : <EnergyFocus userId={session.user.id} />}
    </Screen>
  );
}
