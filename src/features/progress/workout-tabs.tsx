import { Pressable, Text, View } from 'react-native';

import { useThemeColors } from '@/theme';
import { radius, typeScale } from '@/theme/tokens';

type Option = { value: string; label: string };

const HEIGHT = 40;

/**
 * The workouts of the phase as one track of segments. A chip per workout was tried and
 * dropped: a single letter in a chip comes out a circle the size of the day cells right
 * above it, and two round things that size saying different things read as one thing.
 *
 * The registry's `segmented-control` is built around a `BlurView` the brief rules out,
 * a 1.3x scale pop outside the app's motion rule and a pan gesture that would take the
 * page's scroll mid-screen; with those gone it is smaller than this.
 */
export function WorkoutTabs({
  options,
  selected,
  onSelect,
}: {
  options: readonly Option[];
  selected: string;
  onSelect: (value: string) => void;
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
            onPress={() => onSelect(option.value)}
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
