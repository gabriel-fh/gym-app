import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, View } from 'react-native';

import { useThemeColors } from '@/theme';

type Props = { checked: boolean; label: string; onPress: () => void };

/**
 * The box of a row that marks from end to end, on the side of the thumb. Once ticked it
 * goes quiet, because what still weighs on a list is what is left of it. To a screen reader
 * this is the control, and the row around it stays out of the way.
 */
export function CheckBox({ checked, label, onPress }: Props) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={onPress}
      className="h-[60px] w-[60px] items-center justify-center active:opacity-60"
    >
      <View
        style={{ borderColor: checked ? colors.surfaceMuted : colors.textMuted }}
        className={`h-7 w-7 items-center justify-center rounded-sm border-2 ${
          checked ? 'bg-surface-muted' : ''
        }`}
      >
        {checked ? <MaterialCommunityIcons name="check" size={19} color={colors.text} /> : null}
      </View>
    </Pressable>
  );
}
