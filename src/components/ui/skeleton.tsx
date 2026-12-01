import { useEffect, type ReactNode } from 'react';
import { AccessibilityInfo, View, type DimensionValue, type ViewStyle } from 'react-native';

import { ShimmerEffect } from '@/components/ui/reacticx/molecules/Shimmer/Shimmer';
import { useReduceMotion } from '@/lib/reduce-motion';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

const FILL: ViewStyle = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 };

type Props = {
  width?: DimensionValue;
  height: number;
  /** Corner radius; a circle when it is half the height. */
  radius?: number;
  /** A bone on the page is drawn as a surface; one inside a card, a step darker. */
  tone?: 'surface' | 'muted';
};

/**
 * One bone of a loading screen, the size of what will stand there. A slow sheen runs
 * across it, and with reduced motion it stays still.
 */
export function Skeleton({ width = '100%', height, radius = 8, tone = 'surface' }: Props) {
  const colors = useThemeColors();
  const reduceMotion = useReduceMotion();
  const base = tone === 'surface' ? colors.surface : colors.surfaceMuted;
  const sheen = tone === 'surface' ? colors.surfaceMuted : colors.border;

  return (
    <View
      style={{ width, height, borderRadius: radius, backgroundColor: base, overflow: 'hidden' }}
    >
      {reduceMotion ? null : (
        <ShimmerEffect
          preset="custom"
          shimmerColors={[base, sheen, base]}
          duration={1400}
          style={FILL}
        />
      )}
    </View>
  );
}

/**
 * A whole loading layout, one element to a screen reader instead of bone by bone. Its
 * appearing is announced once, since the focus often stays on the tab that opened it.
 */
export function SkeletonScreen({ children }: { children: ReactNode }) {
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(strings.common.loading);
  }, []);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={strings.common.loading}
      accessibilityState={{ busy: true }}
      className="gap-6"
    >
      {children}
    </View>
  );
}

/** A movement of a list while it loads: the thumb and two lines, as ExerciseRow draws it. */
export function SkeletonRow({
  thumb = 48,
  tone = 'muted',
}: {
  thumb?: number;
  tone?: 'surface' | 'muted';
}) {
  return (
    <View className="flex-row items-center gap-3.5">
      <Skeleton width={thumb} height={thumb} radius={14} tone={tone} />
      <View className="flex-1 gap-2">
        <Skeleton width="70%" height={14} tone={tone} />
        <Skeleton width="40%" height={12} tone={tone} />
      </View>
    </View>
  );
}
