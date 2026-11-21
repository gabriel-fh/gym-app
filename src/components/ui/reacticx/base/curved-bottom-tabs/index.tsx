import React, { memo, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { useThemeColors } from '@/theme';
import { fontFamily, tabBarHeight, typeScale } from '@/theme/tokens';

import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';

import { calculateTabPosition, VIEWPORT_WIDTH } from './helper';

/**
 * Adapted from the Reacticx registry. Three things changed and the reasons are the
 * project's own rules:
 *
 * - The registry paints the bar and the floating button with SVG gradients. Both take
 *   one flat colour here, from the tokens, because the app has one accent and no
 *   gradient.
 * - The registry calls `useSharedValue` inside `tabs.map` and keeps the results in a
 *   ref, which breaks the rules of hooks and only survives because the tab count never
 *   changes. One shared value holds the active index instead and each tab derives its
 *   own lift from it.
 * - The bar floats over the gesture area, so the device's bottom inset is added to its
 *   height and to the padding, or the labels are cut off on Android.
 */

// The registry sizes these as a share of the screen, which turns into a tablet-sized
// bar on a tablet. They are fixed here, and the height is the token the pages pad by.
const BAR_HEIGHT = tabBarHeight;
const BUTTON_SIZE = 54;
const LIFT = 34;
const SPRING = { damping: 14, stiffness: 140, mass: 0.6 } as const;

/**
 * The notch travels under the tab you are on. The path is drawn three screens wide so
 * it can slide without ever showing an edge.
 */
function notchPath(screenWidth: number, height: number): string {
  const totalWidth = screenWidth * 3;
  const offset = screenWidth;

  // The curve was drawn at 394 by 86 and is scaled to whatever the bar measures.
  const scaleX = (value: number) => (value / 394) * screenWidth;
  const depth = (43.5 / 86) * height;

  const left = scaleX(133);
  const right = scaleX(258);
  const center = scaleX(197);

  return [
    `M0 0`,
    `L${offset + left} 0`,
    `C${offset + scaleX(159.724)} 0 ${offset + scaleX(172.684)} ${depth} ${offset + center} ${depth}`,
    `C${offset + scaleX(220.932)} ${depth * 0.99} ${offset + scaleX(235.992)} 0 ${offset + right} 0`,
    `L${totalWidth} 0`,
    `V${height}`,
    `H0`,
    `Z`,
  ].join(' ');
}

function Curve({
  position,
  height,
  color,
  edge,
}: {
  position: SharedValue<number>;
  height: number;
  color: string;
  /** A white bar on a near-white page is a 3% step, so the curve needs its own line. */
  edge: string;
}) {
  const screenWidth = Math.ceil(VIEWPORT_WIDTH * 100);
  const style = useAnimatedStyle<ViewStyle>(() => ({
    transform: [{ translateX: position.value }],
  }));

  return (
    <View style={[styles.curveClip, { width: screenWidth }]}>
      <Animated.View style={style}>
        <Svg
          width={screenWidth * 3}
          height={height}
          viewBox={`0 0 ${screenWidth * 3} ${height}`}
        >
          <Path d={notchPath(screenWidth, height)} fill={color} />
          <Path
            d={notchPath(screenWidth, height)}
            fill="none"
            stroke={edge}
            strokeWidth={1}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

function Tab({
  index,
  active,
  focused,
  label,
  icon,
  onPress,
  accent,
  onAccent,
  muted,
}: {
  index: number;
  active: SharedValue<number>;
  focused: boolean;
  label: string;
  icon: (focused: boolean, color: string) => React.ReactNode;
  onPress: () => void;
  accent: string;
  onAccent: string;
  muted: string;
}) {
  const style = useAnimatedStyle<ViewStyle>(() => ({
    transform: [{ translateY: withSpring(active.value === index ? -LIFT : 0, SPRING) }],
  }));

  return (
    <Animated.View style={[styles.tab, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={label}
        onPress={onPress}
        style={styles.press}
      >
        {focused ? (
          <View style={styles.button}>
            <Svg width={BUTTON_SIZE} height={BUTTON_SIZE}>
              <Circle
                cx={BUTTON_SIZE / 2}
                cy={BUTTON_SIZE / 2}
                r={BUTTON_SIZE / 2.2}
                fill={accent}
              />
            </Svg>
            <View style={[StyleSheet.absoluteFill, styles.center]}>
              {icon(true, onAccent)}
            </View>
          </View>
        ) : (
          <>
            {icon(false, muted)}
            <Text style={[styles.label, { color: muted }]} numberOfLines={1}>
              {label}
            </Text>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

function CurvedBottomTabs({ state, descriptors, navigateToTab, insets }: BottomTabBarProps) {
  const colors = useThemeColors();
  const position = useSharedValue(calculateTabPosition(state.index, state.routes.length));
  const active = useSharedValue(state.index);

  useEffect(() => {
    active.value = state.index;
    position.value = withSpring(
      calculateTabPosition(state.index, state.routes.length),
      SPRING,
    );
  }, [state.index, state.routes.length, active, position]);

  return (
    <View
      style={[styles.root, { height: BAR_HEIGHT + insets.bottom, paddingBottom: insets.bottom }]}
    >
      <View style={styles.curve} pointerEvents="none">
        <Curve position={position} height={BAR_HEIGHT} color={colors.surface} edge={colors.border} />
      </View>

      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const label = typeof options.title === 'string' ? options.title : route.name;

        return (
          <Tab
            key={route.key}
            index={index}
            active={active}
            focused={state.index === index}
            label={label}
            accent={colors.accentFill}
            onAccent={colors.onAccent}
            muted={colors.textMuted}
            icon={(focused, color) =>
              options.tabBarIcon?.({ focused, color, size: 24 }) ?? null
            }
            onPress={() => navigateToTab(route.key)}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    backgroundColor: 'transparent',
  },
  curve: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  curveClip: {
    overflow: 'hidden',
  },
  tab: {
    flex: 1,
  },
  press: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  button: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: fontFamily.medium,
    fontSize: typeScale.caption.size,
    textAlign: 'center',
  },
});

export { CurvedBottomTabs };
export default memo(CurvedBottomTabs);
