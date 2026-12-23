import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  ViewStyle,
  type AccessibilityActionEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Caption } from '@/components/ui/typography';
import { radius } from '@/theme/tokens';

import {
  ACTIVE_SCALE_Y,
  LABEL_WIDTH,
  NUDGE_SETTLE,
  SPRING_BOUNCY,
  SPRING_GLIDE,
  THEME,
  THUMB_HEIGHT,
  THUMB_WIDTH,
  TICK_INSET,
  TICK_SIZE,
  TRACK_HEIGHT,
} from './const';
import type { IRangeSlider } from './types';
import { scheduleOnRN } from 'react-native-worklets';

const clamp = (v: number, lo: number, hi: number): number => {
  'worklet';
  return Math.min(hi, Math.max(lo, v));
};

const ADJUST = [{ name: 'increment' }, { name: 'decrement' }];

const RangeSlider: React.FC<IRangeSlider> & React.FunctionComponent<IRangeSlider> =
  memo<IRangeSlider>(
    ({
      value,
      defaultValue = 0,
      onValueChange,
      onRelease,
      min = 0,
      max = 100,
      step = 1,
      showTicks = true,
      labels,
      blankStart = false,
      disabled = false,
      trackColor = THEME.track,
      thumbColor = THEME.thumb,
      tickColor = THEME.tick,
      style,
      accessibilityLabel,
      valueText,
    }: IRangeSlider): React.JSX.Element & React.ReactElement & React.ReactNode => {
      const controlled = value !== undefined;
      const [internal, setInternal] = useState<number>(defaultValue);
      const [trackWidth, setTrackWidth] = useState(0);

      const current = clamp(controlled ? value : internal, min, max);
      const fraction = max > min ? (current - min) / (max - min) : 0;

      const pos = useSharedValue<number>(fraction);
      const scaleY = useSharedValue<number>(1);
      const trackW = useSharedValue<number>(0);
      const lastValue = useSharedValue<number>(current);

      // The gesture is built once. A parent that passes a new function on every render
      // would otherwise rebuild it at every step, in the middle of the drag.
      const handlers = useRef({ onValueChange, onRelease });
      useEffect(() => {
        handlers.current = { onValueChange, onRelease };
      }, [onValueChange, onRelease]);

      // The last step the finger set, which the thumb has already gone to.
      const byHand = useRef<number | null>(null);

      useEffect(() => {
        if (byHand.current === current) {
          return;
        }
        byHand.current = null;
        lastValue.value = current;
        pos.value = withSpring(fraction, SPRING_GLIDE);
      }, [fraction, current, pos, lastValue]);

      const commit = useCallback(
        (next: number) => {
          byHand.current = next;
          if (!controlled) setInternal(next);
          handlers.current.onValueChange?.(next);
        },
        [controlled],
      );

      // A step taken by a screen reader has no hand to lift, so the answer settles once the
      // steps stop, or at once if the bar leaves the screen first.
      const settling = useRef<ReturnType<typeof setTimeout> | null>(null);

      const release = useCallback(() => {
        if (settling.current) {
          clearTimeout(settling.current);
          settling.current = null;
        }
        handlers.current.onRelease?.();
      }, []);

      useEffect(
        () => () => {
          if (settling.current) {
            release();
          }
        },
        [release],
      );

      const onAccessibilityAction = (event: AccessibilityActionEvent) => {
        const by = event.nativeEvent.actionName === 'increment' ? step : -step;
        const next = clamp(current + by, min, max);
        if (disabled || next === current) return;

        if (!controlled) setInternal(next);
        handlers.current.onValueChange?.(next);
        if (settling.current) clearTimeout(settling.current);
        settling.current = setTimeout(release, NUDGE_SETTLE);
      };

      const updateFromX = useCallback(
        (x: number) => {
          'worklet';
          const w = trackW.value;
          if (w <= TICK_INSET * 2) return;
          const ratio = clamp((x - TICK_INSET) / (w - TICK_INSET * 2), 0, 1);
          const raw = min + ratio * (max - min);
          const snapped = clamp(Math.round((raw - min) / step) * step + min, min, max);
          if (snapped !== lastValue.value) {
            lastValue.value = snapped;
            // Moved here, on the UI thread: the thumb never waits for the screen.
            pos.value = withSpring((snapped - min) / (max - min), SPRING_GLIDE);
            scheduleOnRN(commit, snapped);
          }
        },
        [min, max, step, commit, trackW, lastValue, pos],
      );

      const gesture = useMemo(
        () =>
          Gesture.Pan()
            .enabled(!disabled)
            .minDistance(0)
            .onBegin((e) => {
              scaleY.value = withSpring(ACTIVE_SCALE_Y, SPRING_BOUNCY);
              updateFromX(e.x);
            })
            .onUpdate((e) => {
              updateFromX(e.x);
            })
            .onFinalize(() => {
              scaleY.value = withSpring(1, SPRING_BOUNCY);
              scheduleOnRN(release);
            }),
        [disabled, updateFromX, scaleY, release],
      );

      const onLayout = useCallback(
        (e: LayoutChangeEvent) => {
          const w = e.nativeEvent.layout.width;
          trackW.value = w;
          setTrackWidth(w);
        },
        [trackW],
      );

      const thumbStyle = useAnimatedStyle<Pick<ViewStyle, 'transform' | 'left'>>(() => ({
        left: TICK_INSET + pos.value * Math.max(0, trackW.value - TICK_INSET * 2) - THUMB_WIDTH / 2,
        transform: [{ scaleY: scaleY.value }],
      }));

      const ticks = useMemo(() => {
        if (!showTicks || trackWidth <= 0) return [];
        const steps = Math.floor((max - min) / step);
        if (steps <= 0 || steps > 50) return [];
        const usable = trackWidth - TICK_INSET * 2;
        return Array.from({ length: steps + 1 }, (_, i) => ({
          value: min + i * step,
          center: TICK_INSET + (i / steps) * usable,
        })).slice(blankStart ? 1 : 0);
      }, [showTicks, trackWidth, min, max, step, blankStart]);

      return (
        <GestureDetector gesture={gesture}>
          <View
            onLayout={onLayout}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={accessibilityLabel}
            accessibilityValue={valueText ? { text: valueText } : { min, max, now: current }}
            accessibilityActions={ADJUST}
            onAccessibilityAction={onAccessibilityAction}
            accessibilityState={{ disabled }}
            style={[
              styles.track,
              { backgroundColor: trackColor },
              disabled && styles.disabled,
              style,
            ]}
          >
            {ticks.map((t) =>
              // Under the thumb the number would show on both sides of it.
              t.value === current ? null : labels?.[t.value] !== undefined ? (
                <Caption
                  key={t.value}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                  style={[styles.label, { left: t.center - LABEL_WIDTH / 2, color: tickColor }]}
                >
                  {labels[t.value]}
                </Caption>
              ) : (
                <View
                  key={t.value}
                  pointerEvents="none"
                  style={[
                    styles.tick,
                    { left: t.center - TICK_SIZE / 2, backgroundColor: tickColor },
                  ]}
                />
              ),
            )}

            <Animated.View style={[styles.thumb, { backgroundColor: thumbColor }, thumbStyle]} />
          </View>
        </GestureDetector>
      );
    },
  );

const styles = StyleSheet.create({
  track: {
    height: TRACK_HEIGHT,
    width: '100%',
    borderRadius: radius.md,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.5,
  },
  label: {
    position: 'absolute',
    width: LABEL_WIDTH,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  tick: {
    position: 'absolute',
    top: TRACK_HEIGHT / 2 - TICK_SIZE / 2,
    width: TICK_SIZE,
    height: TICK_SIZE,
    borderRadius: TICK_SIZE / 2,
  },
  thumb: {
    position: 'absolute',
    top: (TRACK_HEIGHT - THUMB_HEIGHT) / 2,
    width: THUMB_WIDTH,
    height: THUMB_HEIGHT,
    borderRadius: 4,
  },
});

export { RangeSlider };
export default RangeSlider;
export type { IRangeSlider } from './types';
