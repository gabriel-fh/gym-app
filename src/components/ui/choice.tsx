import { Pressable, Text, View } from 'react-native';

import { minTouchTarget } from '@/theme/tokens';

type Option<Value extends string> = { value: Value; label: string };

type Props<Value extends string> = {
  options: readonly Option<Value>[];
  selected: readonly Value[];
  onToggle: (value: Value) => void;
  multiple?: boolean;
  label: string;
};

/**
 * A row of large tappable options. Selection is marked by a thicker border and by
 * weight, never by color alone, and it never borrows the fill of the primary action.
 */
export function Choice<Value extends string>({
  options,
  selected,
  onToggle,
  multiple = false,
  label,
}: Props<Value>) {
  return (
    <View
      accessibilityRole="radiogroup"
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
            style={{ minHeight: minTouchTarget }}
            className={`grow basis-[45%] items-center justify-center rounded-md px-4 active:opacity-80 ${
              isSelected
                ? 'border-2 border-accent bg-surface'
                : 'border border-border bg-surface'
            }`}
          >
            <Text className={`text-center text-base text-text ${
              isSelected ? 'font-bold' : 'font-medium'
            }`}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
