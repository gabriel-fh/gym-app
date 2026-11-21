import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, Text, View } from 'react-native';

import { useThemeColors } from '@/theme';
import { minTouchTarget } from '@/theme/tokens';

type Option<Value extends string> = {
  value: Value;
  label: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
};

type Props<Value extends string> = {
  options: readonly Option<Value>[];
  selected: readonly Value[];
  onToggle: (value: Value) => void;
  multiple?: boolean;
  label: string;
  /** One per row, for options whose labels run long. */
  columns?: 1 | 2;
};

/**
 * Large tappable options. Selection is marked by a thicker border, by weight and
 * by a check, never by color alone, and it never borrows the fill of the primary
 * action.
 */
export function Choice<Value extends string>({
  options,
  selected,
  onToggle,
  multiple = false,
  label,
  columns = 2,
}: Props<Value>) {
  const colors = useThemeColors();

  return (
    <View
      accessibilityRole={multiple ? undefined : 'radiogroup'}
      accessibilityLabel={label}
      className="flex-row flex-wrap gap-3"
    >
      {options.map((option) => {
        const isSelected = selected.includes(option.value);

        return (
          <Pressable
            key={option.value}
            accessibilityRole={multiple ? 'checkbox' : 'radio'}
            accessibilityState={{ checked: isSelected }}
            accessibilityLabel={option.label}
            onPress={() => onToggle(option.value)}
            style={{ minHeight: minTouchTarget + 8 }}
            className={`flex-row items-center gap-3 rounded-sm bg-surface px-4 ${
              columns === 1 ? 'w-full' : 'grow basis-[45%]'
            } ${isSelected ? 'border-[1.5px] border-accent' : 'border border-border'}`}
          >
            {option.icon ? (
              <MaterialCommunityIcons
                name={option.icon}
                size={22}
                color={isSelected ? colors.text : colors.textMuted}
              />
            ) : null}

            <Text
              className={`flex-1 text-[15px] text-text ${
                isSelected ? 'font-bold' : 'font-medium'
              }`}
            >
              {option.label}
            </Text>

            {isSelected ? (
              <MaterialCommunityIcons name="check" size={18} color={colors.accent} />
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
