import { format } from 'date-fns';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import LineChart from '@/components/ui/reacticx/charts/line-chart';
import { AnimatedProgressBar } from '@/components/ui/reacticx/organisms/progress';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { Body, Caption, Headline, Label } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { BarReps } from '@/features/progress/bar-reps';
import { HeadroomList } from '@/features/progress/headroom-list';
import { LadderBlocks } from '@/features/progress/ladder-blocks';
import { PhaseWeek } from '@/features/progress/phase-week';
import { ProgressSkeleton } from '@/features/progress/progress-skeleton';
import { shortLabels } from '@/features/progress/model';
import { useProgress } from '@/features/progress/use-progress';
import { fromLocalDate, localDateToday } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

const UNIT = {
  reps: strings.assessment.unitReps,
  seconds: strings.assessment.unitSeconds,
} as const;

/** The name a lifter says out loud, falling back to the item label cut at the qualifier. */
function ladderName(itemKey: string, label: string): string {
  return strings.progress.axisNames[itemKey] ?? shortLabels([label])[0];
}

/**
 * A rung of the ladder: done, the one being climbed, or still ahead. The state is
 * carried by the dot and by the weight, never by the ember alone, because small text
 * in ember does not hold up in the light theme.
 */
function Rung({ label, state }: { label: string; state: 'done' | 'next' | 'ahead' }) {
  const colors = useThemeColors();

  return (
    <View className="flex-row items-center gap-2">
      <View
        className="size-2 rounded-full border"
        style={{
          backgroundColor: state === 'done' ? colors.accentFill : 'transparent',
          borderColor: state === 'ahead' ? colors.border : colors.accentFill,
        }}
      />
      <Caption className={state === 'ahead' ? undefined : 'font-bold text-text'}>{label}</Caption>
    </View>
  );
}

/** One measurement, which is the whole series so far. A plot of one point is a dot. */
function Reading({ value, unit, at }: { value: string; unit: string; at: string }) {
  return (
    <View className="flex-row items-baseline gap-2">
      <Text
        style={{
          fontSize: typeScale.title.size,
          letterSpacing: typeScale.title.tracking,
          fontVariant: ['tabular-nums'],
        }}
        className="font-bold text-text"
      >
        {value}
      </Text>
      <Body className="text-text-muted">{unit}</Body>
      <Caption>{at}</Caption>
    </View>
  );
}

/** A block that moved to a screen of its own, and the way back into it. */
function Link({ title, hint, onPress }: { title: string; hint: string; onPress: () => void }) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-lg bg-surface p-4 active:opacity-70"
    >
      <View className="min-w-0 flex-1 gap-0.5">
        <Body className="font-medium">{title}</Body>
        <Caption numberOfLines={1}>{hint}</Caption>
      </View>

      <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
    </Pressable>
  );
}

export default function ProgressScreen() {
  const { session } = useSession();
  const colors = useThemeColors();
  const progress = useProgress(session?.user.id);

  const [workout, setWorkout] = useState<string>('');

  const data = progress.data;

  if (!progress.isLoading && !data?.phase) {
    return (
      <Screen title={strings.tabs.progress}>
        <EmptyState title={strings.progress.empty} body={strings.progress.emptyBody} items={[]} />
      </Screen>
    );
  }

  if (progress.isLoading && !data) {
    return (
      <Screen title={strings.tabs.progress}>
        <ProgressSkeleton />
      </Screen>
    );
  }

  const standing = data?.standing ?? { asked: 0, done: 0, behind: 0 };
  const ladder = data?.ladder ?? null;
  const weights = data?.weights ?? [];
  const bars = data?.bars ?? [];
  const headroom = data?.headroom ?? [];
  const planned = data?.planned ?? 0;
  const notStarted = Boolean(data?.phase && localDateToday() < data.phase.startsOn);

  const status =
    standing.behind === 0
      ? strings.progress.onTrack
      : standing.behind === 1
        ? strings.progress.missingOne
        : strings.progress.missingMany.replace('%s', String(standing.behind));

  return (
    <Screen title={strings.tabs.progress} subtitle={data?.phase?.name}>
      <View className="gap-4">
        <View className="gap-0.5">
          <Headline>{status}</Headline>
          <Caption>
            {notStarted && data?.phase
              ? strings.progress.phaseStarts.replace(
                  '%s',
                  format(fromLocalDate(data.phase.startsOn), 'dd/MM'),
                )
              : strings.progress.statusHint}
          </Caption>
        </View>

        <PhaseWeek days={data?.days ?? []} />

        <View className="gap-1.5">
          <AnimatedProgressBar
            progress={planned > 0 ? Math.min(1, (data?.done ?? 0) / planned) : 0}
            height={8}
            borderRadius={4}
            progressColor={colors.accentFill}
            trackColor={colors.surfaceMuted}
          />
          <Caption style={{ fontVariant: ['tabular-nums'] }}>
            {strings.progress.weekResult
              .replace('%s', String(data?.done ?? 0))
              .replace('%s', String(planned))}
          </Caption>
        </View>
      </View>

      {ladder ? (
        <View className="gap-3 rounded-lg bg-surface p-4">
          <View className="gap-0.5">
            <Label>{ladderName(ladder.itemKey, ladder.label)}</Label>
            <Caption numberOfLines={2}>
              {`${ladder.fromTest ? strings.progress.ladderFromTest : strings.progress.ladderBest}${
                ladder.next === null
                  ? ` ${strings.progress.ladderDone}`
                  : ` ${strings.progress.ladderStep.replace('%s', String(ladder.next))}`
              }`}
            </Caption>
          </View>

          <View className="flex-row items-baseline gap-2">
            <Text
              style={{
                fontSize: typeScale.title.size,
                letterSpacing: typeScale.title.tracking,
                fontVariant: ['tabular-nums'],
              }}
              className="font-bold text-text"
            >
              {ladder.current}
            </Text>
            <Body className="text-text-muted">{UNIT[ladder.unit]}</Body>
          </View>

          <LadderBlocks
            total={ladder.next ?? ladder.rungs[ladder.rungs.length - 1]}
            done={ladder.current}
          />

          <View className="flex-row justify-between">
            {ladder.rungs.map((rung) => (
              <Rung
                key={rung}
                label={String(rung)}
                state={ladder.current >= rung ? 'done' : rung === ladder.next ? 'next' : 'ahead'}
              />
            ))}
          </View>
        </View>
      ) : null}

      <View className="gap-3 rounded-lg bg-surface p-4">
        <View className="gap-0.5">
          <Label>{strings.progress.barReps}</Label>
          <Caption numberOfLines={2}>
            {bars.length > 0 ? strings.progress.barRepsHint : strings.progress.barRepsEmpty}
          </Caption>
        </View>

        {bars.length > 0 ? <BarReps sessions={bars} /> : null}
      </View>

      <View className="gap-3">
        <View className="gap-0.5">
          <Label>{strings.progress.headroom}</Label>
          <Caption numberOfLines={2}>
            {headroom.length > 0 ? strings.progress.headroomHint : strings.progress.headroomEmpty}
          </Caption>
        </View>

        {headroom.length > 0 ? (
          <HeadroomList workouts={headroom} selected={workout} onSelect={setWorkout} />
        ) : null}
      </View>

      {weights.length > 0 ? (
        <View className="gap-3 rounded-lg bg-surface p-4">
          <View className="gap-0.5">
            <Label>{strings.progress.weight}</Label>
            <Caption>
              {weights.length < 2
                ? strings.progress.weightNeedTwo
                : strings.progress.weightHint
                    .replace('%s', String(weights[weights.length - 1].value))
                    .replace(
                      '%s',
                      format(fromLocalDate(weights[weights.length - 1].date), 'dd/MM'),
                    )}
            </Caption>
          </View>

          {weights.length === 1 ? (
            <Reading
              value={String(weights[0].value)}
              unit={strings.calendar.weightUnit}
              at={format(fromLocalDate(weights[0].date), 'dd/MM')}
            />
          ) : (
            <LineChart.Root
              data={weights.map((point, index) => ({ x: index, y: point.value }))}
              curve="linear"
              horizontalPadding={14}
              verticalPadding={14}
              enablePan
              panDelay={220}
              style={{ height: 140 }}
            >
              <LineChart.Grid count={3} color={colors.border} thickness={1} />
              <LineChart.Line color={colors.text} thickness={2} />
              <LineChart.Indicator color={colors.text} radius={5} borderColor={colors.surface} />
              <LineChart.Cursor
                color={colors.text}
                radius={5}
                borderColor={colors.surface}
                showCrosshair
                crosshairColor={colors.border}
              />
              <LineChart.Tooltip
                format={(point) =>
                  `${point.y} ${strings.calendar.weightUnit} · ${
                    weights[point.x] ? format(fromLocalDate(weights[point.x].date), 'dd/MM') : ''
                  }`
                }
              />
            </LineChart.Root>
          )}
        </View>
      ) : null}

      <View className="gap-3">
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
    </Screen>
  );
}
