import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';

import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { fontFamily, typeScale } from '@/theme/tokens';

import { Body, Caption } from './typography';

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

  // A field stands on the page, where the step in tone alone was too faint to find in the
  // light theme, so it keeps an outline. The same line names the focus and the error.
  const ring = error ? 'border-danger' : focused ? 'border-accent' : 'border-border';

  return (
    <View className="w-full gap-2">
      <Body className="font-medium">{label}</Body>

      <View
        className={`min-h-[56px] flex-row items-center rounded-md border-[1.5px] bg-surface pl-4 ${ring}`}
      >
        {icon ? (
          <MaterialCommunityIcons
            name={icon}
            size={20}
            color={focused ? colors.text : colors.textMuted}
            style={{ marginRight: 12 }}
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
          style={{
            color: colors.text,
            fontFamily: fontFamily.regular,
            fontSize: typeScale.body.size,
          }}
          className={`min-h-[53px] min-w-0 flex-1 ${revealable ? '' : 'pr-4'}`}
        />

        {revealable ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? strings.auth.hidePassword : strings.auth.showPassword}
            onPress={() => setRevealed((value) => !value)}
            className="min-h-[53px] w-[52px] items-center justify-center active:opacity-60"
          >
            <MaterialCommunityIcons
              name={revealed ? 'eye-off-outline' : 'eye-outline'}
              size={22}
              color={colors.textMuted}
            />
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <View accessibilityLiveRegion="polite" className="flex-row items-start gap-2">
          <MaterialCommunityIcons
            name="alert-circle-outline"
            size={16}
            color={colors.danger}
            style={{ marginTop: 1 }}
          />
          <Caption className="flex-1 text-danger">{error}</Caption>
        </View>
      ) : hint ? (
        <Caption>{hint}</Caption>
      ) : null}
    </View>
  );
}
