import { format } from 'date-fns';
import { useState } from 'react';
import { Text, View } from 'react-native';

import BarChart from '@/components/ui/reacticx/charts/bar-chart';
import type { IBarChartPoint } from '@/components/ui/reacticx/charts/bar-chart/types';
import LineChart from '@/components/ui/reacticx/charts/line-chart';
import RadarChart from '@/components/ui/reacticx/charts/radar-chart';
import { Choice } from '@/components/ui/choice';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { Body, Caption, Label } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { usePhases } from '@/features/progress/use-phases';
import { useProfile } from '@/features/progress/use-profile';
import { useProgress } from '@/features/progress/use-progress';
import type { Record_ } from '@/features/progress/model';
import { fromLocalDate, localDateToday } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

const UNIT: Record<Record_['unit'], string> = {
  reps: strings.assessment.unitReps,
  seconds: strings.assessment.unitSeconds,
  kg: strings.assessment.unitKg,
};

/**
 * A number that is the whole answer. The chart skill's own rule: when the job is one
 * headline, a plot is the wrong shape for it.
 */
function Tile({ value, label, hint }: { value: string; label: string; hint: string }) {
  return (
    <View className="flex-1 gap-0.5 rounded-lg bg-surface p-4">
      <Caption>{label}</Caption>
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
      <Caption numberOfLines={1}>{hint}</Caption>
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

function Key({ color, label }: { color: string; label: string }) {
  return (
    <View className="flex-row items-center gap-2">
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
      <Caption>{label}</Caption>
    </View>
  );
}

export default function ProgressScreen() {
  const { session } = useSession();
  const colors = useThemeColors();
  const progress = useProgress(session?.user.id);
  const profile = useProfile(session?.user.id, progress.data?.phase?.id ?? null);
  const phases = usePhases(session?.user.id);

  const [picked, setPicked] = useState<number | null>(null);
  const [movement, setMovement] = useState<string | null>(null);

  const data = progress.data;
  const weeks = data?.weeks ?? [];

  const bars: IBarChartPoint[] = weeks.map((week) => ({
    label: strings.progress.weekShort.replace('%s', String(week.number)),
    value: week.done,
  }));

  // A full week reaches the top, so the bar says "done out of owed" without a second
  // series fighting the first for the same axis.
  const ceiling = Math.max(1, ...weeks.map((week) => week.planned));
  const selected = picked === null ? null : (weeks[picked] ?? null);
  // A phase that has not opened has nothing to be behind on, so it shows no bars.
  const notStarted = Boolean(data?.phase && localDateToday() < data.phase.startsOn);
  const plotted = bars.length > 0 && !notStarted;

  const weights = data?.weights ?? [];
  const histories = data?.histories ?? [];
  const history = histories.find((entry) => entry.exerciseId === movement) ?? histories[0] ?? null;

  if (!progress.isLoading && !data?.phase) {
    return (
      <Screen title={strings.tabs.progress}>
        <EmptyState title={strings.progress.empty} body={strings.progress.emptyBody} items={[]} />
      </Screen>
    );
  }

  return (
    <Screen title={strings.tabs.progress} subtitle={data?.phase?.name}>
      <View className="flex-row gap-3">
        <Tile
          label={strings.progress.streak}
          value={String(data?.streak ?? 0)}
          hint={strings.progress.streakDays}
        />
        <Tile
          label={strings.progress.workouts}
          value={String(data?.done ?? 0)}
          hint={strings.progress.ofPhase.replace('%s', String(data?.planned ?? 0))}
        />
      </View>

      <View className="gap-3 rounded-lg bg-surface p-4">
        <View className="gap-0.5">
          <Label>{strings.progress.adherence}</Label>
          <Caption numberOfLines={1}>
            {selected
              ? strings.progress.weekResult
                  .replace('%s', String(selected.done))
                  .replace('%s', String(selected.planned))
              : notStarted
                ? strings.progress.phaseStarts.replace(
                    '%s',
                    format(fromLocalDate(data?.phase?.startsOn ?? ''), 'dd/MM'),
                  )
                : strings.progress.adherenceHint}
          </Caption>
        </View>

        {plotted ? (
          <BarChart.Root
            data={bars}
            maxY={ceiling}
            tickCount={3}
            barRatio={0.3}
            style={{ height: 150 }}
            onBarChange={(_point, index) => setPicked(index)}
            onGestureEnd={() => setPicked(null)}
          >
            <BarChart.Grid color={colors.border} thickness={1} />
            <BarChart.YAxis
              format={(value) => String(Math.round(value))}
              style={{ color: colors.textMuted, fontSize: typeScale.caption.size }}
            />
            <BarChart.Bars
              color={colors.accentFill}
              activeColor={colors.accent}
              radius={6}
            />
            <BarChart.XAxis
              style={{ color: colors.textMuted, fontSize: typeScale.caption.size }}
              activeStyle={{ color: colors.text }}
            />
          </BarChart.Root>
        ) : null}
      </View>

      <View className="gap-3 rounded-lg bg-surface p-4">
        <View className="gap-0.5">
          <Label>{strings.progress.byExercise}</Label>
          <Caption>
            {!history
              ? strings.progress.bestSet
              : history.points.length < 2
                ? strings.progress.needTwo
                : strings.progress.lastPoint
                    .replace('%s', String(history.points[history.points.length - 1].value))
                    .replace('%s', UNIT[history.unit])
                    .replace(
                      '%s',
                      format(
                        fromLocalDate(history.points[history.points.length - 1].date),
                        'dd/MM',
                      ),
                    )}
          </Caption>
        </View>

        {histories.length > 0 ? (
          <Choice
            size="chip"
            label={strings.progress.byExercise}
            options={histories.map((entry) => ({ value: entry.exerciseId, label: entry.name }))}
            selected={history ? [history.exerciseId] : []}
            onToggle={setMovement}
          />
        ) : (
          <Caption>{strings.progress.noRecords}</Caption>
        )}

        {history && history.points.length === 1 ? (
          <Reading
            value={String(history.points[0].value)}
            unit={UNIT[history.unit]}
            at={format(fromLocalDate(history.points[0].date), 'dd/MM')}
          />
        ) : null}

        {history && history.points.length >= 2 ? (
          <LineChart.Root
            data={history.points.map((point, index) => ({ x: index, y: point.value }))}
            curve="linear"
            minY={0}
            // Without it the first point sits on the edge and the last one hangs off it.
            horizontalPadding={14}
            verticalPadding={14}
            enablePan
            // A quick swipe belongs to the page; a finger that stays belongs to the line.
            panDelay={220}
            style={{ height: 160 }}
          >
            <LineChart.Grid count={3} color={colors.border} thickness={1} />
            <LineChart.Area colors={[colors.accent]} opacity={0.12} />
            <LineChart.Line color={colors.accent} thickness={2} />
            <LineChart.Indicator color={colors.accent} radius={5} borderColor={colors.surface} />
            <LineChart.Cursor
              color={colors.accent}
              radius={5}
              borderColor={colors.surface}
              showCrosshair
              crosshairColor={colors.border}
            />
            <LineChart.Tooltip
              format={(point) =>
                strings.progress.pointAt
                  .replace('%s', String(point.y))
                  .replace('%s', UNIT[history.unit])
                  .replace(
                    '%s',
                    history.points[point.x]
                      ? format(fromLocalDate(history.points[point.x].date), 'dd/MM')
                      : '',
                  )
              }
            />
          </LineChart.Root>
        ) : null}
      </View>

      <View className="gap-3 rounded-lg bg-surface p-4">
        <View className="gap-0.5">
          <Label>{strings.progress.weight}</Label>
          <Caption>
            {weights.length === 0
              ? strings.progress.weightNone
              : weights.length < 2
                ? strings.progress.weightNeedTwo
                : strings.progress.weightHint
                    .replace('%s', String(weights[weights.length - 1].value))
                    .replace('%s', format(fromLocalDate(weights[weights.length - 1].date), 'dd/MM'))}
          </Caption>
        </View>

        {weights.length === 1 ? (
          <Reading
            value={String(weights[0].value)}
            unit={strings.calendar.weightUnit}
            at={format(fromLocalDate(weights[0].date), 'dd/MM')}
          />
        ) : null}

        {weights.length >= 2 ? (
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
        ) : null}
      </View>

      <View className="gap-3 rounded-lg bg-surface p-4">
        <View className="gap-0.5">
          <Label>{strings.progress.profile}</Label>
          <Caption>
            {profile.data?.hasFinal
              ? strings.progress.profileHint
              : strings.progress.profileWaiting}
          </Caption>
        </View>

        {profile.data?.hasFinal ? (
          <>
            <RadarChart.Root
              data={[
                { name: strings.progress.start, values: profile.data.initial },
                { name: strings.progress.end, values: profile.data.final },
              ]}
              axes={profile.data.axes.map((axis) => axis.short)}
              maxValue={1}
              levels={4}
              // Room for the names: the default radius pushes them off both edges.
              radius={96}
              labelInset={30}
              // A 300 tall chart that captures the pan traps the page's own scroll.
              // The shape is read, not interrogated: the numbers live in the assessment.
              enableGesture={false}
              style={{ height: 300 }}
            >
              <RadarChart.Grid color={colors.border} thickness={1} />
              <RadarChart.Axes color={colors.border} thickness={1} />
              <RadarChart.Shapes
                colors={[colors.textMuted, colors.accent]}
                thickness={2}
                fillOpacity={0.14}
                showDots
                dotRadius={4}
              />
              <RadarChart.Labels
                style={{ color: colors.textMuted, fontSize: typeScale.caption.size }}
                activeStyle={{ color: colors.text }}
              />
            </RadarChart.Root>

            {/* Two series, so the names are present and the shape is never colour alone. */}
            <View className="flex-row justify-center gap-5">
              <Key color={colors.textMuted} label={strings.progress.start} />
              <Key color={colors.accent} label={strings.progress.end} />
            </View>
          </>
        ) : null}
      </View>

      <View className="gap-3">
        <View className="gap-0.5">
          <Label>{strings.progress.phases}</Label>
          <Caption>{strings.progress.phasesHint}</Caption>
        </View>

        <View className="gap-1 rounded-lg bg-surface px-4 py-2">
          {(phases.data ?? []).map((phase) => (
            <View key={phase.id} className="flex-row items-center gap-3 py-2.5">
              <View
                style={{ width: 34, height: 34, borderRadius: 8 }}
                className={`items-center justify-center ${
                  phase.status === 'active' ? 'bg-accent-fill' : 'bg-background'
                }`}
              >
                <Text
                  style={{ fontSize: typeScale.caption.size, fontVariant: ['tabular-nums'] }}
                  className={`font-bold ${
                    phase.status === 'active' ? 'text-on-accent' : 'text-text'
                  }`}
                >
                  {phase.number}
                </Text>
              </View>

              <View className="min-w-0 flex-1 gap-0.5">
                <Body numberOfLines={1} className="font-medium">
                  {phase.name}
                </Body>
                <Caption numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>
                  {`${strings.progress.phaseRange
                    .replace('%s', format(fromLocalDate(phase.startsOn), 'dd/MM'))
                    .replace('%s', format(fromLocalDate(phase.endsOn), 'dd/MM'))} · ${
                    phase.done === 1
                      ? strings.progress.phaseDoneOne
                      : strings.progress.phaseDone.replace('%s', String(phase.done))
                  }`}
                </Caption>
              </View>

              <Caption>
                {phase.status === 'active'
                  ? strings.progress.phaseActive
                  : phase.status === 'scheduled'
                    ? strings.progress.phaseScheduled
                    : strings.progress.phaseDoneLabel}
              </Caption>
            </View>
          ))}
        </View>
      </View>

      <View className="gap-3">
        <View className="gap-0.5">
          <Label>{strings.progress.records}</Label>
          <Caption>{strings.progress.recordsHint}</Caption>
        </View>

        {data && data.records.length > 0 ? (
          <View className="gap-1 rounded-lg bg-surface px-4 py-2">
            {data.records.map((record) => (
              <View key={record.exerciseId} className="flex-row items-center gap-3 py-2">
                <Body numberOfLines={1} className="min-w-0 flex-1">
                  {record.name}
                </Body>
                <Text
                  style={{ fontSize: typeScale.body.size, fontVariant: ['tabular-nums'] }}
                  className="font-semibold text-text"
                >
                  {record.best}
                </Text>
                <View style={{ width: 34 }}>
                  <Caption>{UNIT[record.unit]}</Caption>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <Caption>{strings.progress.noRecords}</Caption>
        )}
      </View>
    </Screen>
  );
}
