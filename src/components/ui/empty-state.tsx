import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Text, View } from 'react-native';

import { useThemeColors } from '@/theme';

import { IconBadge } from './icon-badge';
import { Body, Muted } from './typography';

type Props = {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  body: string;
  /** What this screen will hold, so the empty state teaches it. */
  items?: readonly { icon: keyof typeof MaterialCommunityIcons.glyphMap; text: string }[];
};

export function EmptyState({ icon, title, body, items }: Props) {
  const colors = useThemeColors();

  return (
    <View className="gap-6 py-4">
      <IconBadge name={icon} size={56} />

      <View className="gap-2">
        <Body className="font-bold text-xl">{title}</Body>
        <Muted className="text-[17px]">{body}</Muted>
      </View>

      {items?.length ? (
        <View className="gap-3 pt-1">
          {items.map((item) => (
            <View key={item.text} className="flex-row items-center gap-3">
              <MaterialCommunityIcons name={item.icon} size={18} color={colors.textMuted} />
              <Text className="flex-1 font-sans text-[15px] text-text-muted">{item.text}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
