import { View } from 'react-native';

import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';

const PIPS = [0, 1, 2];

type Props = {
  /** The day takes a weighing, so its field is coming. */
  weighable: boolean;
  /** The day has passed with nothing trained, so it will offer to be marked. */
  markable: boolean;
};

/** The day sheet while its day loads, as tall as it will be, so it opens only once. */
export function DaySkeleton({ weighable, markable }: Props) {
  return (
    <SkeletonScreen>
      <View className="gap-4">
        <View className="h-[22px] justify-center">
          <Skeleton width="70%" height={14} tone="muted" />
        </View>

        {weighable ? (
          <View className="h-12 flex-row items-center justify-between">
            <Skeleton width={44} height={14} tone="muted" />
            <Skeleton width={112} height={48} radius={14} tone="muted" />
          </View>
        ) : null}

        <View className="h-12 flex-row items-center justify-between gap-3">
          <View className="flex-1 gap-2">
            <Skeleton width="80%" height={14} tone="muted" />
            <Skeleton width="60%" height={12} tone="muted" />
          </View>
          <View className="flex-row gap-2">
            {PIPS.map((pip) => (
              <Skeleton key={pip} width={48} height={48} radius={14} tone="muted" />
            ))}
          </View>
        </View>

        {markable ? (
          <View className="mt-1.5 h-12 flex-row items-center justify-between gap-4">
            <View className="flex-1 gap-2">
              <Skeleton width="96%" height={12} tone="muted" />
              <Skeleton width="74%" height={12} tone="muted" />
            </View>
            <Skeleton width={174} height={48} radius={14} tone="muted" />
          </View>
        ) : null}
      </View>
    </SkeletonScreen>
  );
}
