import { Text, View } from 'react-native';

import { useThemeColors } from '@/theme';

import { Mark } from './mark';

type Props = {
  size?: number;
  name: string;
};

/** The mark beside the name, set in the label voice so it reads as a stamp. */
export function BrandLockup({ size = 28, name }: Props) {
  const colors = useThemeColors();

  return (
    <View className="flex-row items-center gap-3">
      <Mark size={size} bars={colors.text} stroke={colors.accent} />
      <Text
        style={{ letterSpacing: 2.4, textTransform: 'uppercase' }}
        className="font-bold text-sm text-text"
      >
        {name}
      </Text>
    </View>
  );
}
