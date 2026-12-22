import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { haptics } from '@/lib/haptics';
import { useThemeColors } from '@/theme';
import {
  fontFamily,
  radius,
  tabBarGap,
  tabBarInset,
  tabBarRowHeight,
  typeScale,
} from '@/theme/tokens';

/** Opacity of the ground from the bottom of the bar down, as the last pair of a hex colour. */
const VEIL = 'F0';

/**
 * The bar floats: it clears the bottom edge and both sides, so the page runs under and
 * around it rather than stopping at a full-width wall. A shadow is allowed here and
 * nowhere else in the app, because this is the one thing that is genuinely off the
 * page rather than part of it.
 *
 * Under it the page fades into the ground. A card or a button cut by the bar and showing
 * again below it reads as one more control of the bar. The fade takes the touch too, so
 * a tap that lands just under a tab does not open what is hidden there.
 *
 * The tab you are on carries the accent on the icon alone. Its label goes to full text
 * colour and a heavier weight: ember under a 13 dp letter reads 3.5:1 on the light bar.
 */
export function TabBar({ state, descriptors, navigateToTab, insets }: BottomTabBarProps) {
  const colors = useThemeColors();
  const below = insets.bottom + tabBarGap;

  return (
    <View pointerEvents="box-none" style={[styles.root, { paddingBottom: below }]}>
      <LinearGradient
        colors={[
          `${colors.background}00`,
          `${colors.background}${VEIL}`,
          `${colors.background}${VEIL}`,
        ]}
        locations={[0, tabBarRowHeight / (tabBarRowHeight + below), 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.bar, { height: tabBarRowHeight, backgroundColor: colors.surface }]}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label = typeof options.title === 'string' ? options.title : route.name;
          const focused = state.index === index;

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              onPress={() => {
                if (!focused) {
                  haptics.select();
                }
                navigateToTab(route.key);
              }}
              style={styles.tab}
            >
              {options.tabBarIcon?.({
                focused,
                color: focused ? colors.accent : colors.textMuted,
                size: 23,
              }) ?? null}
              <Text
                numberOfLines={1}
                style={[
                  styles.label,
                  {
                    color: focused ? colors.text : colors.textMuted,
                    fontFamily: focused ? fontFamily.semibold : fontFamily.medium,
                  },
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
