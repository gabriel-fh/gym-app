import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { useReduceMotion } from '@/lib/reduce-motion';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { fontFamily, typeScale } from '@/theme/tokens';

const LETTERS = Array.from(strings.coach.thinking);
/** Letters on each side of the light that catch some of it. */
const REACH = 4;
const DIM = 0.4;
const SWEEP_MS = 1500;

function Letter({
  letter,
  index,
  sweep,
}: {
  letter: string;
  index: number;
  sweep: SharedValue<number>;
}) {
  const colors = useThemeColors();
  const lit = useAnimatedStyle(() => {
    const light = sweep.get() * (LETTERS.length + REACH * 2) - REACH;
    return { opacity: DIM + (1 - DIM) * Math.max(0, 1 - Math.abs(light - index) / REACH) };
  });

  return (
    <Animated.Text
      style={[
        { color: colors.text, fontFamily: fontFamily.medium, fontSize: typeScale.body.size },
        lit,
      ]}
    >
      {letter}
    </Animated.Text>
  );
}

/**
 * The wait for an answer. A light runs across the word, the way the sheen runs across a
 * skeleton, so a slow answer does not look like a stuck one. With reduced motion it is still.
 */
export function Thinking() {
  const still = useReduceMotion();
  const sweep = useSharedValue(0.5);

  useEffect(() => {
    if (still) {
      sweep.set(0.5);
      return;
    }

    sweep.set(0);
    sweep.set(withRepeat(withTiming(1, { duration: SWEEP_MS, easing: Easing.linear }), -1));
    return () => cancelAnimation(sweep);
  }, [still, sweep]);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={strings.coach.thinking}
      accessibilityLiveRegion="polite"
      className="flex-row py-1"
    >
      {LETTERS.map((letter, index) => (
        <Letter key={index} letter={letter} index={index} sweep={sweep} />
      ))}
    </View>
  );
}
