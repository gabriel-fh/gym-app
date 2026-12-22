import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';

import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

import { Caption, Label } from './typography';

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

  // The field is a filled surface at rest. A ring appears only to show focus or to
  // name an error, both of which have to be visible.
  const ring = error
    ? 'border-[1.5px] border-danger'
    : focused
      ? 'border-[1.5px] border-accent'
      : 'border-[1.5px] border-transparent';

  return (
    <View className="w-full gap-2">
      <Label>{label}</Label>

      <View
        className={`h-[58px] flex-row items-center gap-3 rounded-md bg-surface-muted px-4 ${ring}`}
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
          style={{ color: colors.text, fontSize: typeScale.body.size }}
          className="h-full flex-1 font-sans"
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
          <Caption className="flex-1 text-danger">{error}</Caption>
        </View>
      ) : hint ? (
        <Caption>{hint}</Caption>
      ) : null}
    </View>
  );
}
