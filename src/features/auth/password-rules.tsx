import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Text, View } from 'react-native';

import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

const RULES = [
  { label: strings.auth.ruleLength, test: (value: string) => value.length >= 10 },
  {
    label: strings.auth.ruleCase,
    test: (value: string) => /[a-z]/.test(value) && /[A-Z]/.test(value),
  },
  { label: strings.auth.ruleDigit, test: (value: string) => /\d/.test(value) },
] as const;

/**
 * What the server will demand, shown while there is still time to satisfy it,
 * instead of after a rejected round trip.
 */
export function PasswordRules({ value }: { value: string }) {
  const colors = useThemeColors();

  return (
    <View className="gap-2">
      {RULES.map((rule) => {
        const met = rule.test(value);

        return (
          <View key={rule.label} className="flex-row items-center gap-2">
            <MaterialCommunityIcons
              name={met ? 'check' : 'minus'}
              size={16}
              color={met ? colors.success : colors.textMuted}
            />
            <Text
              accessibilityLabel={`${rule.label}${met ? ', pronto' : ''}`}
              className={`font-sans text-sm ${met ? 'text-text' : 'text-text-muted'}`}
            >
              {rule.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
