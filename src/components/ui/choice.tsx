import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { useThemeColors } from '@/theme';
import { minTouchTarget, typeScale } from '@/theme/tokens';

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
  /** One per row, for options whose labels run long. Tiles only. */
  columns?: 1 | 2;
  /**
   * `tile` is a setup choice, read once and left alone. `chip` is a value set inside a
   * sheet, where ten options have to fit above the keyboard and the labels are a word.
   */
  size?: 'tile' | 'chip';
  /**
   * Chips on one line that scrolls sideways. Six long names wrapped over four rows
   * push what they filter off the screen, and a filter below its own chart is not a
   * filter any more.
   */
  scroll?: boolean;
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
  size = 'tile',
  scroll = false,
}: Props<Value>) {
  const colors = useThemeColors();
  const chip = size === 'chip';

  const items = options.map((option) => {
    const isSelected = selected.includes(option.value);

    return (
      <Pressable
        key={option.value}
        accessibilityRole={multiple ? 'checkbox' : 'radio'}
        accessibilityState={{ checked: isSelected }}
        accessibilityLabel={option.label}
        onPress={() => onToggle(option.value)}
        style={{ minHeight: chip ? 44 : minTouchTarget + 8 }}
        className={`flex-row items-center px-4 ${
          chip
            ? 'gap-2 rounded-full bg-surface-muted'
            : `gap-3 rounded-sm bg-surface ${columns === 1 ? 'w-full' : 'grow basis-[45%]'}`
        } ${isSelected ? 'border-[1.5px] border-accent' : 'border border-border'}`}
      >
        {option.icon ? (
          <MaterialCommunityIcons
            name={option.icon}
            size={chip ? 18 : 22}
            color={isSelected ? colors.text : colors.textMuted}
          />
        ) : null}

        <Text
          style={{ fontSize: chip ? typeScale.caption.size : typeScale.body.size }}
          className={`text-text ${chip ? '' : 'flex-1'} ${
            isSelected ? 'font-bold' : 'font-medium'
          }`}
        >
          {option.label}
        </Text>

        {isSelected && !chip ? (
          <MaterialCommunityIcons name="check" size={18} color={colors.accent} />
        ) : null}
      </Pressable>
    );
  });

  if (scroll) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole={multiple ? undefined : 'radiogroup'}
        accessibilityLabel={label}
        contentContainerStyle={{ gap: 8, paddingRight: 16 }}
      >
        {items}
      </ScrollView>
    );
  }

  return (
    <View
      accessibilityRole={multiple ? undefined : 'radiogroup'}
      accessibilityLabel={label}
      className={`flex-row flex-wrap ${chip ? 'gap-2' : 'gap-3'}`}
    >
      {items}
    </View>
  );
}
