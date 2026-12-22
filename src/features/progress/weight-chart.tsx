import { format } from 'date-fns';
import { View } from 'react-native';

import LineChart from '@/components/ui/reacticx/charts/line-chart';
import { Caption } from '@/components/ui/typography';
import { writeDecimal } from '@/lib/decimal';
import { fromLocalDate, type LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

const HEIGHT = 140;
const PADDING = 14;

const NUMBERS = { fontVariant: ['tabular-nums' as const] };

const day = (date: LocalDate) => format(fromLocalDate(date), 'dd/MM');

/** The weighings of the phase in a line, with the two values and the two dates it runs between. */
export function WeightChart({
  weights,
}: {
  weights: readonly { date: LocalDate; value: number }[];
}) {
  const colors = useThemeColors();
  const values = weights.map((point) => point.value);
  const high = Math.max(...values);
  const low = Math.min(...values);

  return (
    <View className="flex-row gap-2">
      {/* Centred on the first and the last line of the grid. A flat line sits on the last. */}
      <View
        className="items-end justify-between"
        style={{ height: HEIGHT, paddingVertical: PADDING - typeScale.caption.lineHeight / 2 }}
      >
        <Caption style={NUMBERS}>{high > low ? writeDecimal(high) : ''}</Caption>
        <Caption style={NUMBERS}>{writeDecimal(low)}</Caption>
      </View>

      <View className="min-w-0 flex-1 gap-1">
        <LineChart.Root
          data={weights.map((point, index) => ({ x: index, y: point.value }))}
          curve="linear"
          horizontalPadding={PADDING}
          verticalPadding={PADDING}
          enablePan
          panDelay={220}
          style={{ height: HEIGHT }}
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
              `${writeDecimal(point.y)} ${strings.calendar.weightUnit} em ${
                weights[point.x] ? day(weights[point.x].date) : ''
              }`
            }
          />
        </LineChart.Root>

        <View className="flex-row justify-between">
          <Caption style={NUMBERS}>{day(weights[0].date)}</Caption>
          <Caption style={NUMBERS}>{day(weights[weights.length - 1].date)}</Caption>
        </View>
      </View>
    </View>
  );
}
