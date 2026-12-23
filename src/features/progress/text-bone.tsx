import { View, type DimensionValue } from 'react-native';

import { Skeleton } from '@/components/ui/skeleton';
import { typeScale } from '@/theme/tokens';

/** A line of text while it loads: the height of the line it stands for, so nothing jumps. */
export function TextBone({
  width,
  step = 'body',
  tone = 'muted',
}: {
  width: DimensionValue;
  step?: keyof typeof typeScale;
  tone?: 'surface' | 'muted';
}) {
  return (
    <View style={{ width, height: typeScale[step].lineHeight }} className="justify-center">
      <Skeleton height={Math.round(typeScale[step].size * 0.8)} radius={4} tone={tone} />
    </View>
  );
}
