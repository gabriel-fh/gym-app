import { useSegments } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tabBarHeight } from '@/theme/tokens';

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
}: Props) {
  const insets = useSafeAreaInsets();
  // Inside the tabs the bar is frosted and floats, so the page has to end above it.
  const underTabBar = useSegments()[0] === '(tabs)' ? tabBarHeight : 0;
  const bottom = insets.bottom + underTabBar;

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

  const body = <View className="gap-6 px-5">{children}</View>;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-background"
    >
      {scroll ? (
        <ScrollView
          className="flex-1"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: insets.top + 28, paddingBottom: bottom + 28 }}
        >
          {header}
          {body}
        </ScrollView>
      ) : (
        <View className="flex-1" style={{ paddingTop: insets.top + 28 }}>
          {header}
          {body}
        </View>
      )}

      {footer ? (
        <View
          className="gap-2 bg-background px-5 pt-3"
          style={{ paddingBottom: bottom + 14 }}
        >
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
