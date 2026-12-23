import { Pressable, Text, View } from 'react-native';

import { haptics } from '@/lib/haptics';
import { useThemeColors } from '@/theme';
import { radius, typeScale } from '@/theme/tokens';

const HEIGHT = 40;

/**
 * A short exclusive choice as one track of segments: the parts of a tab, the workouts of
 * the phase. A chip per workout was tried and dropped: a single letter in a chip comes out
 * a circle the size of the day cells, and two round things that size read as one thing.
 *
 * The registry's `segmented-control` is built around a `BlurView` the brief rules out,
 * a 1.3x scale pop outside the app's motion rule and a pan gesture that would take the
 * page's scroll mid-screen; with those gone it is smaller than this.
 */
export function Segments<Value extends string>({
  options,
  selected,
  onSelect,
}: {
  options: readonly { value: Value; label: string }[];
  selected: Value;
  onSelect: (value: Value) => void;
}) {
  const colors = useThemeColors();

  return (
    <View
      style={{ borderRadius: radius.md, backgroundColor: colors.surfaceMuted }}
      className="flex-row gap-1 p-1"
    >
      {options.map((option) => {
        const active = option.value === selected;

        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={option.label}
            onPress={() => {
              if (!active) {
                haptics.select();
              }
              onSelect(option.value);
            }}
            hitSlop={{ top: 4, bottom: 4 }}
            style={{
              height: HEIGHT,
              borderRadius: radius.sm + 2,
              backgroundColor: active ? colors.surface : 'transparent',
            }}
            className="flex-1 items-center justify-center active:opacity-70"
          >
            <Text
              style={{
                fontSize: typeScale.body.size,
                letterSpacing: typeScale.body.tracking,
                color: active ? colors.text : colors.textMuted,
              }}
              className={active ? 'font-bold' : 'font-medium'}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
