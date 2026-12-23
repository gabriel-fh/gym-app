import { View } from 'react-native';

import { Headline } from '@/components/ui/typography';
import { useThemeColors } from '@/theme';

import { Mark } from './mark';

/** The mark beside the name, above the title of a page that has no tab bar yet. */
export function BrandLockup({ name }: { name: string }) {
  const colors = useThemeColors();

  return (
    <View className="flex-row items-center gap-2.5 pb-8 pt-4">
      <Mark width={36} bars={colors.text} stroke={colors.accent} />
      <Headline>{name}</Headline>
    </View>
  );
}
