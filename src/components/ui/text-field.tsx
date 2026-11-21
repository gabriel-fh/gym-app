import { useState } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';

import { minTouchTarget } from '@/theme/tokens';
import { useThemeColors } from '@/theme';

type Props = Omit<TextInputProps, 'className' | 'style'> & {
  label: string;
  hint?: string;
  error?: string;
};

export function TextField({ label, hint, error, ...input }: Props) {
  const colors = useThemeColors();
  const [focused, setFocused] = useState(false);

  return (
    <View className="w-full gap-2">
      <Text className="font-medium text-base text-text-muted">{label}</Text>
      <TextInput
        {...input}
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        onFocus={(event) => {
          setFocused(true);
          input.onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          input.onBlur?.(event);
        }}
        style={{ minHeight: minTouchTarget, color: colors.text }}
        className={`rounded-md border bg-surface px-4 font-sans text-lg ${
          error ? 'border-danger' : focused ? 'border-accent' : 'border-border'
        }`}
      />
      {error ? (
        <Text className="font-sans text-base text-danger">{error}</Text>
      ) : hint ? (
        <Text className="font-sans text-base text-text-muted">{hint}</Text>
      ) : null}
    </View>
  );
}
