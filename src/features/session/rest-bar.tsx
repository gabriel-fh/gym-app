import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Caption } from '@/components/ui/typography';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { minTouchTarget } from '@/theme/tokens';

import { ADJUST_STEP_SECONDS, formatClock, read, type RestState } from './rest-timer';

type Props = {
  rest: RestState;
  /** What the next set is, written out, so the bar answers "and then what". */
  upNext: string | null;
  onAdjust: (deltaSeconds: number) => void;
  onSkip: () => void;
};

function Control({
  label,
  icon,
  text,
  onPress,
}: {
  label: string;
  icon?: 'close';
  text?: string;
  onPress: () => void;
}) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ minWidth: 52, height: minTouchTarget }}
      className="items-center justify-center rounded-md bg-surface-muted px-3 active:opacity-70"
    >
      {icon ? (
        <MaterialCommunityIcons name={icon} size={22} color={colors.text} />
      ) : (
        <Text
          style={{ fontSize: 15, fontVariant: ['tabular-nums'] }}
          className="font-semibold text-text"
        >
          {text}
        </Text>
      )}
    </Pressable>
  );
}

/**
 * The rest, pinned to the bottom of whatever screen I am on. It does not take the
 * screen over: the workout stays readable behind it, because knowing what is next is
 * part of resting. The count is the largest thing on the bar, for a phone on the floor.
 */
export function RestBar({ rest, upNext, onAdjust, onSkip }: Props) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  if (rest.status !== 'running') {
    return null;
  }

  const reading = read(rest, now);
  const over = reading.overrunSeconds > 0;

  return (
    <View className="gap-3 rounded-lg bg-surface p-4">
      <View className="flex-row items-center gap-4">
        <View className="min-w-0 flex-1 gap-0.5">
          <Caption>{over ? strings.session.restOver : strings.session.restBetween}</Caption>
          {upNext ? (
            <Caption numberOfLines={1} className="text-text">
              {upNext}
            </Caption>
          ) : null}
        </View>

        <Text
          accessibilityLabel={`${strings.session.rest} ${formatClock(
            over ? reading.overrunSeconds : reading.remainingSeconds,
          )}`}
          style={{
            fontSize: 52,
            lineHeight: 54,
            letterSpacing: -2,
            fontVariant: ['tabular-nums'],
          }}
          className={`font-bold ${over ? 'text-accent' : 'text-text'}`}
        >
          {formatClock(over ? reading.overrunSeconds : reading.remainingSeconds)}
        </Text>
      </View>

      <View className="flex-row gap-2.5">
        <Control
          label={`-${ADJUST_STEP_SECONDS} segundos`}
          text={`-${ADJUST_STEP_SECONDS} s`}
          onPress={() => onAdjust(-ADJUST_STEP_SECONDS)}
        />
        <Control
          label={`+${ADJUST_STEP_SECONDS} segundos`}
          text={`+${ADJUST_STEP_SECONDS} s`}
          onPress={() => onAdjust(ADJUST_STEP_SECONDS)}
        />
        <View className="flex-1" />
        <Control label={strings.session.restSkip} icon="close" onPress={onSkip} />
      </View>
    </View>
  );
}
