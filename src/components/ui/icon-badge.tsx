import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { View } from 'react-native';

import { useThemeColors } from '@/theme';

type Props = {
  name: keyof typeof MaterialCommunityIcons.glyphMap;
  size?: number;
  /** The one accented thing on the screen. The glyph goes ember on a plain tile. */
  accent?: boolean;
};

/**
 * A drawn icon on a tile of surface tone. The accent variant tints the glyph, never the
 * tile: an ember block with a black glyph on it reads as a hazard sign.
 */
export function IconBadge({ name, size = 52, accent = false }: Props) {
  const colors = useThemeColors();

  return (
    <View
      style={{ width: size, height: size }}
      className="items-center justify-center rounded-md bg-surface-muted"
    >
      <MaterialCommunityIcons
        name={name}
        size={Math.round(size * 0.48)}
        color={accent ? colors.accent : colors.text}
      />
    </View>
  );
}
