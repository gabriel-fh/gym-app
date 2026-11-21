import { useState } from 'react';
import { Text, View } from 'react-native';

import BarChart from '@/components/ui/reacticx/charts/bar-chart';
import type { IBarChartPoint } from '@/components/ui/reacticx/charts/bar-chart/types';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { Body, Caption, Label } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { useProgress } from '@/features/progress/use-progress';
import type { Record_ } from '@/features/progress/model';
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

export default function ProgressScreen() {
  const { session } = useSession();
  const colors = useThemeColors();
  const progress = useProgress(session?.user.id);

  const [picked, setPicked] = useState<number | null>(null);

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
  const plotted = bars.length > 0 && (data?.done ?? 0) > 0;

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
              : plotted
                ? strings.progress.adherenceHint
                : strings.progress.noWorkouts}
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
