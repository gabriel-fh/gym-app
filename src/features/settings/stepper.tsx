import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, View } from 'react-native';

import { Numeral } from '@/components/ui/typography';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

type Props = {
  value: string;
  onLess: () => void;
  onMore: () => void;
  lessLabel: string;
  moreLabel: string;
  /** `lg` is the hour of the reminder; `md` sits at the end of a line that names it. */
  size?: 'lg' | 'md';
};

const HEIGHT = { lg: 56, md: 48 } as const;

/**
 * Less and more on the two ends of one track, with the value between them. A number set
 * once in a while takes the height of a control, not the third of a page a clock takes.
 */
export function Stepper({ value, onLess, onMore, lessLabel, moreLabel, size = 'md' }: Props) {
  const colors = useThemeColors();
  const step = typeScale[size === 'lg' ? 'title' : 'body'];

  const end = (icon: 'minus' | 'plus', label: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ minHeight: HEIGHT[size] }}
      className="w-[46px] items-center justify-center active:opacity-60"
    >
      <MaterialCommunityIcons name={icon} size={22} color={colors.text} />
    </Pressable>
  );

  return (
    <View
      className={`flex-row items-center rounded-md bg-surface-muted ${
        size === 'lg' ? 'flex-1' : 'w-[156px]'
      }`}
    >
      {end('minus', lessLabel, onLess)}
      <Numeral
        accessibilityLiveRegion="polite"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ fontSize: step.size, lineHeight: step.lineHeight, letterSpacing: step.tracking }}
        className={`flex-1 text-center ${size === 'lg' ? 'font-bold' : 'font-semibold'}`}
      >
        {value}
      </Numeral>
      {end('plus', moreLabel, onMore)}
    </View>
  );
}
