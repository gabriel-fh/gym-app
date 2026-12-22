import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, View } from 'react-native';

import { haptics } from '@/lib/haptics';
import { useThemeColors } from '@/theme';

type Props = {
  checked: boolean;
  label: string;
  onPress: () => void;
};

/**
 * A mark for one line of a list. It fills with the colour of the text, not with the
 * ember: a list of done things in the accent would drown the one action on the screen.
 */
export function Tick({ checked, label, onPress }: Props) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={() => {
        haptics.mark(!checked);
        onPress();
      }}
      className="h-11 w-11 items-center justify-center active:opacity-60"
    >
      <View
        style={{ borderColor: checked ? colors.text : colors.textMuted }}
        className={`h-6 w-6 items-center justify-center rounded-sm border-2 ${
          checked ? 'bg-text' : ''
        }`}
      >
        {checked ? (
          <MaterialCommunityIcons name="check" size={17} color={colors.background} />
        ) : null}
      </View>
    </Pressable>
  );
}
