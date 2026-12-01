import { useSegments } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tabBarHeight } from '@/theme/tokens';

import { useAnyBand } from './top-bands';
import { Muted, ScreenTitle } from './typography';

type Props = {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  /** Pinned within reach of the thumb. It is held by space, not by a rule. */
  footer?: ReactNode;
  scroll?: boolean;
  /** Something that sits beside the title, such as the step counter. */
  headerRight?: ReactNode;
  /** The body takes the rest of the screen, for a page that scrolls on its own. */
  fill?: boolean;
  /** A stamp above the title, such as the brand lockup. */
  above?: ReactNode;
};

export function Screen({
  title,
  subtitle,
  children,
  footer,
  scroll = true,
  headerRight,
  above,
  fill = false,
}: Props) {
  const insets = useSafeAreaInsets();
  const inTabs = useSegments()[0] === '(tabs)';
  // The tab bar floats, so the page has to end above it.
  const bottom = insets.bottom + (inTabs ? tabBarHeight : 0);

  /**
   * A band above the tabs has already spent the status bar's inset. Spending it twice
   * leaves a hole between the band and the title.
   */
  const banded = useAnyBand();
  const top = inTabs && banded ? 18 : insets.top + 28;

  const header = title ? (
    <View className="gap-2 px-5 pb-7">
      {above ? <View className="pb-5">{above}</View> : null}
      <View className="flex-row items-start justify-between gap-4">
        <ScreenTitle className="flex-1">{title}</ScreenTitle>
        {headerRight}
      </View>
      {subtitle ? <Muted>{subtitle}</Muted> : null}
    </View>
  ) : null;

  const body = <View className={`gap-6 px-5 ${fill ? 'flex-1' : ''}`}>{children}</View>;

  /**
   * With edge to edge, Android stopped resizing the window for the keyboard, so a field
   * at the bottom of the screen ends up under it. The screen gives up exactly the height
   * the keyboard took, which is what puts the field back where I can see what I type.
   */
  const keyboard = useAnimatedKeyboard();
  const lift = useAnimatedStyle(() => ({ paddingBottom: keyboard.height.get() }));

  // With the keyboard up there is no tab bar to clear: the field sits right on it.
  const footerBottom = useAnimatedStyle(() => ({
    paddingBottom: keyboard.height.get() > 0 ? 14 : bottom + 14,
  }));

  return (
    <Animated.View className="flex-1 bg-background" style={lift}>
      {scroll ? (
        <ScrollView
          className="flex-1"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: top, paddingBottom: bottom + 28 }}
        >
          {header}
          {body}
        </ScrollView>
      ) : (
        <View className="flex-1" style={{ paddingTop: top }}>
          {header}
          {body}
        </View>
      )}

      {/* Content scrolls up under the status bar; without a ground behind the clock, the
          clock sits on top of whatever card is passing. A band, when there is one, is that
          ground already. */}
      {scroll && !(inTabs && banded) ? (
        <View
          pointerEvents="none"
          className="absolute left-0 right-0 top-0 bg-background"
          style={{ height: insets.top }}
        />
      ) : null}

      {footer ? (
        <Animated.View className="gap-2 bg-background px-5 pt-3" style={footerBottom}>
          {footer}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}
