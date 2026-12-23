import { View } from 'react-native';

import { strings } from '@/strings';

type Props = {
  current: number;
  total: number;
};

/** Where I am in the flow, drawn with the same strokes as the week. */
export function Steps({ current, total }: Props) {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 1, max: total, now: current }}
      accessibilityLabel={strings.onboarding.step
        .replace('%s', String(current))
        .replace('%s', String(total))}
      className="h-8 flex-row items-center gap-1.5"
    >
      {Array.from({ length: total }, (_, index) => (
        <View
          key={index}
          className={`h-1 rounded-[1px] ${
            index < current ? 'w-4 bg-accent' : 'w-2.5 bg-surface-muted'
          }`}
        />
      ))}
    </View>
  );
}
