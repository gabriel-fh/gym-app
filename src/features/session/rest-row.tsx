import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Caption } from '@/components/ui/typography';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { minTouchTarget, typeScale } from '@/theme/tokens';

import { formatClock, read, type RestState } from './rest-timer';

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
  /**
   * On the exercise screen the rest is the thing happening, so while it runs the row
   * grows and the count takes the title step. In the list it stays a row, because
   * there it is one line of a plan.
   */
  prominent?: boolean;
};

/**
 * The rest, in the row that already names it. While nothing runs it shows what the
 * phase asks for and a play; while it runs it counts down in place. There is no
 * separate panel: a second thing on the screen saying the same number is one thing too
 * many.
 */
export function RestRow({
  plannedSeconds,
  rest,
  exerciseId,
  onStart,
  onStop,
  inset = false,
  prominent = false,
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

  const reading = read(rest, now);
  const over = running && reading.overrunSeconds > 0;

  const seconds = running
    ? over
      ? reading.overrunSeconds
      : reading.remainingSeconds
    : plannedSeconds;

  const big = prominent && running;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={running ? strings.session.restSkip : strings.session.restStart}
      onPress={running ? onStop : onStart}
      style={{ minHeight: big ? 76 : minTouchTarget }}
      className={`flex-row items-center gap-3 px-4 active:opacity-70 ${
        inset ? 'border-t border-background' : 'rounded-md bg-surface'
      }`}
    >
      <Text
        style={{
          fontSize: big ? typeScale.title.size : typeScale.body.size,
          letterSpacing: big ? typeScale.title.tracking : 0,
          fontVariant: ['tabular-nums'],
        }}
        className={`font-bold ${over ? 'text-accent' : 'text-text'}`}
      >
        {formatClock(seconds)}
      </Text>

      <Caption className="flex-1">
        {over ? strings.session.restOver : strings.session.restBetween}
      </Caption>

      <MaterialCommunityIcons
        name={running ? 'close' : 'play'}
        size={big ? 28 : 24}
        color={running ? colors.accent : colors.text}
      />
    </Pressable>
  );
}
