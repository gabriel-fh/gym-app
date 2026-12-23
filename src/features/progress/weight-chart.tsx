import { format } from 'date-fns';
import { View } from 'react-native';

import LineChart from '@/components/ui/reacticx/charts/line-chart';
import { Body, Caption } from '@/components/ui/typography';
import { fill } from '@/features/diet/words';
import { writeDecimal } from '@/lib/decimal';
import { fromLocalDate, type LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

type Weight = { date: LocalDate; value: number };

const HEIGHT = 104;
const PADDING = 8;

const NUMBERS = { fontVariant: ['tabular-nums' as const] };

const day = (date: LocalDate) => format(fromLocalDate(date), 'dd/MM');
const kilos = (value: number) => `${writeDecimal(value)} ${strings.calendar.weightUnit}`;

/** One weighing with its day. The latest carries the weight, being the one that is asked for. */
function Reading({
  weight,
  latest = false,
  end = false,
}: {
  weight: Weight;
  latest?: boolean;
  /** Set against the right edge, over the end of the line. */
  end?: boolean;
}) {
  return (
    <View className={`shrink ${end ? 'items-end' : ''}`}>
      <Body style={NUMBERS} className={latest ? 'font-semibold' : 'font-medium'}>
        {kilos(weight.value)}
      </Body>
      <Caption style={NUMBERS}>{day(weight.date)}</Caption>
    </View>
  );
}

/**
 * The weighings of the phase in a line, between the first and the last, written over its
 * two ends. One weighing is the whole series so far, and a plot of one point is a dot, so
 * it is only written.
 */
export function WeightChart({ weights }: { weights: readonly Weight[] }) {
  const colors = useThemeColors();
  const first = weights[0];
  const last = weights[weights.length - 1];

  if (weights.length < 2) {
    return last ? <Reading weight={last} latest /> : null;
  }

  return (
    <View className="gap-3">
      <View className="flex-row justify-between gap-4">
        <Reading weight={first} />
        <Reading weight={last} latest end />
      </View>

      <View>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: PADDING - 2,
            height: 1,
            backgroundColor: colors.border,
          }}
        />

        {/* The finger has to rest on the line first, so a swipe over it still scrolls the page. */}
        <LineChart.Root
          data={weights.map((point, index) => ({ x: index, y: point.value }))}
          curve="linear"
          horizontalPadding={PADDING}
          verticalPadding={PADDING}
          enablePan
          panDelay={220}
          style={{ height: HEIGHT }}
        >
          <LineChart.Line color={colors.text} thickness={2} />
          <LineChart.Indicator
            color={colors.text}
            radius={5}
            borderColor={colors.surface}
            pulsating={false}
          />
          <LineChart.Cursor
            color={colors.text}
            radius={5}
            borderColor={colors.surface}
            showCrosshair
            crosshairColor={colors.border}
          />
          <LineChart.Tooltip
            format={(point) =>
              fill(
                strings.progress.pointAt,
                writeDecimal(point.y),
                strings.calendar.weightUnit,
                weights[point.x] ? day(weights[point.x].date) : '',
              )
            }
          />
        </LineChart.Root>
      </View>
    </View>
  );
}
