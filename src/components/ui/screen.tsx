import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  /** Pinned at the bottom, within reach of the thumb. */
  footer?: ReactNode;
  scroll?: boolean;
};

export function Screen({ title, subtitle, children, footer, scroll = true }: Props) {
  const insets = useSafeAreaInsets();

  const body = (
    <View className="gap-6 px-5">
      {title ? (
        <View className="gap-2">
          <Text
            accessibilityRole="header"
            className="font-bold text-3xl leading-tight text-text"
          >
            {title}
          </Text>
          {subtitle ? (
            <Text className="font-sans text-lg leading-snug text-text-muted">{subtitle}</Text>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-background"
    >
      {scroll ? (
        <ScrollView
          className="flex-1"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingTop: insets.top + 24, paddingBottom: 24 }}
        >
          {body}
        </ScrollView>
      ) : (
        <View className="flex-1" style={{ paddingTop: insets.top + 24 }}>
          {body}
        </View>
      )}
      {footer ? (
        <View
          className="gap-3 border-t border-border bg-background px-5 pt-4"
          style={{ paddingBottom: insets.bottom + 16 }}
        >
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
