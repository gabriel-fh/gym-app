import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { View } from 'react-native';

import { useThemeColors } from '@/theme';

type Props = {
  name: keyof typeof MaterialCommunityIcons.glyphMap;
  size?: number;
  /** The ember square, for the one thing the screen is about. */
  accent?: boolean;
};

/** A drawn icon on its own block, the app's stand-in for an illustration. */
export function IconBadge({ name, size = 56, accent = false }: Props) {
  const colors = useThemeColors();

  return (
    <View
      style={{ width: size, height: size }}
      className={`items-center justify-center rounded-sm ${
        accent ? 'bg-accent' : 'border border-border bg-surface'
      }`}
    >
      <MaterialCommunityIcons
        name={name}
        size={Math.round(size * 0.5)}
        color={accent ? colors.onAccent : colors.text}
      />
    </View>
  );
}
