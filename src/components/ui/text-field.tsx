import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';

import { useThemeColors } from '@/theme';

import { SectionLabel } from './typography';

type Props = Omit<TextInputProps, 'className' | 'style'> & {
  label: string;
  hint?: string;
  error?: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  /** Adds the control that reveals the typed password. */
  revealable?: boolean;
};

export function TextField({
  label,
  hint,
  error,
  icon,
  revealable = false,
  secureTextEntry,
  ...input
}: Props) {
  const colors = useThemeColors();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const border = error
    ? 'border-danger'
    : focused
      ? 'border-text'
      : 'border-border';

  return (
    <View className="w-full gap-2">
      <SectionLabel>{label}</SectionLabel>

      <View
        className={`h-14 flex-row items-center gap-3 rounded-sm border bg-surface px-4 ${border}`}
      >
        {icon ? (
          <MaterialCommunityIcons
            name={icon}
            size={20}
            color={focused ? colors.text : colors.textMuted}
          />
        ) : null}

        <TextInput
          {...input}
          accessibilityLabel={label}
          secureTextEntry={secureTextEntry && !revealed}
          placeholderTextColor={colors.textMuted}
          onFocus={(event) => {
            setFocused(true);
            input.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            input.onBlur?.(event);
          }}
          style={{ color: colors.text }}
          className="h-full flex-1 font-sans text-[17px]"
        />

        {revealable ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Esconder a senha' : 'Mostrar a senha'}
            onPress={() => setRevealed((value) => !value)}
            hitSlop={12}
            className="active:opacity-60"
          >
            <MaterialCommunityIcons
              name={revealed ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color={colors.textMuted}
            />
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <View className="flex-row items-center gap-2">
          <MaterialCommunityIcons name="alert-circle-outline" size={15} color={colors.danger} />
          <Text className="flex-1 font-sans text-sm text-danger">{error}</Text>
        </View>
      ) : hint ? (
        <Text className="font-sans text-sm leading-5 text-text-muted">{hint}</Text>
      ) : null}
    </View>
  );
}
