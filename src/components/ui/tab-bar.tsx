import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useThemeColors } from '@/theme';
import {
  fontFamily,
  radius,
  tabBarGap,
  tabBarInset,
  tabBarRowHeight,
  typeScale,
} from '@/theme/tokens';

/**
 * The bar floats: it clears the bottom edge and both sides, so the page runs under and
 * around it rather than stopping at a full-width wall. A shadow is allowed here and
 * nowhere else in the app, because this is the one thing that is genuinely off the
 * page rather than part of it.
 *
 * The tab you are on is the only thing on the bar that carries the accent, icon and
 * label together, so the bar never needs a second mark to say where you are.
 */
export function TabBar({ state, descriptors, navigateToTab, insets }: BottomTabBarProps) {
  const colors = useThemeColors();

  return (
    <View
      pointerEvents="box-none"
      style={[styles.root, { paddingBottom: insets.bottom + tabBarGap }]}
    >
      <View style={[styles.bar, { height: tabBarRowHeight, backgroundColor: colors.surface }]}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label = typeof options.title === 'string' ? options.title : route.name;
          const focused = state.index === index;
          const tint = focused ? colors.accent : colors.textMuted;

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              onPress={() => navigateToTab(route.key)}
              style={styles.tab}
            >
              {options.tabBarIcon?.({ focused, color: tint, size: 23 }) ?? null}
              <Text
                numberOfLines={1}
                style={[
                  styles.label,
                  { color: tint, fontFamily: focused ? fontFamily.semibold : fontFamily.medium },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: tabBarInset,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.lg,
    paddingHorizontal: 6,
    // Android draws the shadow from elevation alone; the rest is for parity elsewhere.
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 8,
  },
  label: {
    fontSize: typeScale.caption.size,
    textAlign: 'center',
  },
});
