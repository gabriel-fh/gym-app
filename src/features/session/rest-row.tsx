import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Caption } from '@/components/ui/typography';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { minTouchTarget, typeScale } from '@/theme/tokens';

import { formatClock } from '@/lib/duration';

import { read, type RestState } from './rest-timer';

type Props = {
  /** What the phase asks for, shown while nothing is running. */
  plannedSeconds: number;
  rest: RestState;
  /** The exercise this row belongs to, so another block's rest never shows here. */
  exerciseId: string;
  onStart: () => void;
  onStop: () => void;
  /** Dropped into the block it belongs to, or standing on its own. */
  inset?: boolean;
  /** Half a row, beside the load, instead of the full width. */
  compact?: boolean;
  /** When a tap also records a set, what it records, said on the row instead of the rest. */
  logs?: string | null;
};

/**
 * The rest, in the row that already names it. While nothing runs it shows what the
 * phase asks for and a play; while it runs it counts down in place. There is no
 * separate panel: a second thing on the screen saying the same number is one thing too
 * many. The count stops at zero, where the alarm is.
 */
export function RestRow({
  plannedSeconds,
  rest,
  exerciseId,
  onStart,
  onStop,
  inset = false,
  compact = false,
  logs = null,
}: Props) {
  const colors = useThemeColors();
  const running = rest.status === 'running' && rest.exerciseId === exerciseId;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!running) {
      return;
    }

    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [running]);

  // Nothing counts up here: the rest ends at zero, and the row goes back to the
  // number the phase asks for.
  const seconds = running ? read(rest, now).remainingSeconds : plannedSeconds;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={running ? strings.session.restSkip : (logs ?? strings.session.restStart)}
      onPress={running ? onStop : onStart}
      style={{ minHeight: minTouchTarget }}
      className={`${
        compact
          ? 'flex-1 gap-1 rounded-md bg-surface-muted p-3.5'
          : `flex-row items-center gap-3 px-4 ${
              inset ? 'border-t border-background' : 'rounded-md bg-surface'
            }`
      } active:opacity-70`}
    >
      {compact ? (
        <>
          <View className="flex-row items-center justify-between gap-2">
            <Caption numberOfLines={1} className="flex-1">
              {strings.session.rest}
            </Caption>
            <MaterialCommunityIcons
              name={running ? 'stop' : 'play'}
              size={18}
              color={running ? colors.accent : colors.textMuted}
            />
          </View>
          <Text
            style={{ fontSize: typeScale.body.size, fontVariant: ['tabular-nums'] }}
            className="font-medium text-text"
          >
            {formatClock(seconds)}
          </Text>
        </>
      ) : (
        <>
          <Text
            style={{ fontSize: typeScale.body.size, fontVariant: ['tabular-nums'] }}
            className="font-semibold text-text"
          >
            {formatClock(seconds)}
          </Text>

          <Caption className="flex-1">
            {!running && logs ? logs : strings.session.restBetween}
          </Caption>

          <MaterialCommunityIcons
            name={running ? 'stop' : logs ? 'check' : 'play'}
            size={24}
            color={running ? colors.accent : colors.text}
          />
        </>
      )}
    </Pressable>
  );
}
