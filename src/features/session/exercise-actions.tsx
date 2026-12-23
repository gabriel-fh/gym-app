import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Body, Caption } from '@/components/ui/typography';
import { useThemeColors } from '@/theme';

type Icon = keyof typeof MaterialCommunityIcons.glyphMap;

/** A number of the exercise you can act on: the load you change, the rest you start. */
export function Fact({
  value,
  label,
  icon,
  accessibilityLabel,
  expanded,
  onPress,
}: {
  value: string;
  label: string;
  icon: Icon;
  accessibilityLabel: string;
  /** What it opens is on the screen. Left out when it opens nothing. */
  expanded?: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ expanded }}
      onPress={onPress}
      className="min-h-[60px] min-w-0 flex-1 flex-row items-center justify-between gap-2 rounded-md bg-surface-muted px-3.5 py-2 active:opacity-70"
    >
      <View className="min-w-0 flex-1">
        <Body className="font-semibold" style={{ fontVariant: ['tabular-nums'] }}>
          {value}
        </Body>
        <Caption>{label}</Caption>
      </View>
      <MaterialCommunityIcons name={icon} size={22} color={colors.textMuted} />
    </Pressable>
  );
}

/** An action in words on the page, at the touch size of the session. */
export function LooseAction({
  icon,
  label,
  quiet = false,
  disabled = false,
  onPress,
}: {
  icon: Icon;
  label: string;
  quiet?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  const muted = quiet || disabled;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="min-h-[56px] shrink flex-row items-center gap-2.5 active:opacity-60"
    >
      <MaterialCommunityIcons
        name={icon}
        size={21}
        color={muted ? colors.textMuted : colors.text}
      />
      <Body className={`shrink font-medium ${muted ? 'text-text-muted' : 'text-text'}`}>
        {label}
      </Body>
    </Pressable>
  );
}

/** A line of the closing list: what is looked for once in a while, never mid-set. */
export function ListAction({
  icon,
  label,
  first = false,
  busy = false,
  onPress,
}: {
  icon: Icon;
  label: string;
  first?: boolean;
  busy?: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={onPress}
      className={`min-h-[56px] flex-row items-center gap-[13px] py-2 active:opacity-60 ${
        first ? '' : 'border-t border-border'
      }`}
    >
      <MaterialCommunityIcons name={icon} size={19} color={colors.textMuted} />
      <Body className="flex-1">{label}</Body>
      {busy ? (
        <ActivityIndicator size="small" color={colors.textMuted} />
      ) : (
        <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} />
      )}
    </Pressable>
  );
}
