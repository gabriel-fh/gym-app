import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { View } from 'react-native';

import { useThemeColors } from '@/theme';

type Props = {
  name: keyof typeof MaterialCommunityIcons.glyphMap;
  size?: number;
  /** Paints the whole tile in the accent. Ember never sits as a glyph on grey. */
  accent?: boolean;
  /** The tile is on an ink field, so it takes the ink's own surfaces. */
  onInk?: boolean;
};

/** A drawn icon on a filled tile. */
export function IconBadge({ name, size = 52, accent = false, onInk = false }: Props) {
  const colors = useThemeColors();

  const tile = accent ? 'bg-accent' : onInk ? 'bg-ink-muted' : 'bg-surface-muted';
  const glyph = accent ? colors.onAccent : onInk ? colors.onInk : colors.text;

  return (
    <View
      style={{ width: size, height: size }}
      className={`items-center justify-center rounded-md ${tile}`}
    >
      <MaterialCommunityIcons name={name} size={Math.round(size * 0.48)} color={glyph} />
    </View>
  );
}
