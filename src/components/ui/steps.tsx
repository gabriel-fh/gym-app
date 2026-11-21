import { View } from 'react-native';

type Props = {
  current: number;
  total: number;
};

/** Where I am in the flow, drawn with the same strokes as the week. */
export function Steps({ current, total }: Props) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 1, max: total, now: current }}
      accessibilityLabel={`Passo ${current} de ${total}`}
      className="flex-row items-center gap-1.5"
    >
      {Array.from({ length: total }, (_, index) => (
        <View
          key={index}
          className={`h-1 rounded-[1px] ${
            index < current ? 'w-5 bg-accent' : 'w-3 bg-surface-muted'
          }`}
        />
      ))}
    </View>
  );
}
