import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, {
  FadeOut,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Polygon } from 'react-native-svg';

import { useScheme, colors, brand } from '@/theme';

import { MARK_BARS, MARK_STROKE, MARK_VIEW_BOX } from './mark-geometry';

const AnimatedPolygon = Animated.createAnimatedComponent(Polygon);

const BAR_STEP_MS = 90;
const BAR_FADE_MS = 140;
const STROKE_FADE_MS = 180;
const TOTAL_MS = BAR_STEP_MS * MARK_BARS.length + STROKE_FADE_MS;
const MARK_SIZE = 180;

type PieceProps = {
  points: string;
  fill: string;
  delay: number;
  duration: number;
  enabled: boolean;
};

function Piece({ points, fill, delay, duration, enabled }: PieceProps) {
  const opacity = useSharedValue(enabled ? 0 : 1);

  useEffect(() => {
    if (enabled) {
      opacity.value = withDelay(delay, withTiming(1, { duration }));
    }
  }, [delay, duration, enabled, opacity]);

  const animatedProps = useAnimatedProps(() => ({ opacity: opacity.value }));

  return <AnimatedPolygon points={points} fill={fill} animatedProps={animatedProps} />;
}

/**
 * Covers the first frame with the same mark the native splash shows, so the handover
 * reads as one motion. The app renders underneath the whole time: nothing waits on this.
 */
export function SplashTransition() {
  const scheme = useScheme();
  const palette = colors[scheme];
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) {
        setReduceMotion(enabled);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (reduceMotion === null) {
      return;
    }
    const timer = setTimeout(() => setDone(true), reduceMotion ? 220 : TOTAL_MS + 120);
    return () => clearTimeout(timer);
  }, [reduceMotion]);

  if (done || reduceMotion === null) {
    return null;
  }

  const animate = !reduceMotion;
  const barFill = scheme === 'dark' ? brand.chalk : brand.iron;

  return (
    <Animated.View
      exiting={FadeOut.duration(180)}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: palette.background }]}
    >
      <View style={styles.center}>
        <Svg width={MARK_SIZE} height={MARK_SIZE} viewBox={MARK_VIEW_BOX} aria-hidden>
          {MARK_BARS.map((bar, barIndex) =>
            bar.map((points) => (
              <Piece
                key={points}
                points={points}
                fill={barFill}
                delay={barIndex * BAR_STEP_MS}
                duration={BAR_FADE_MS}
                enabled={animate}
              />
            )),
          )}
          <Piece
            points={MARK_STROKE}
            fill={brand.ember}
            delay={MARK_BARS.length * BAR_STEP_MS}
            duration={STROKE_FADE_MS}
            enabled={animate}
          />
        </Svg>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
