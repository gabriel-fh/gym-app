import { View } from 'react-native';

import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';

const FACT_HEIGHT = 60;

/**
 * A movement opened from nowhere that knows it yet: the picture edge to edge, the name,
 * the day's numbers and how it is done, each where the page will put it.
 */
export function MovementSkeleton({ headerHeight }: { headerHeight: number }) {
  return (
    <SkeletonScreen>
      <Skeleton height={headerHeight} radius={0} />
      {/* The page starts 20 under the picture, and the gap between blocks is already 24. */}
      <View className="-mt-1 gap-6 px-5">
        <Skeleton width="65%" height={32} />
        <View className="gap-3">
          <View className="flex-row gap-3">
            <View className="flex-1">
              <Skeleton height={FACT_HEIGHT} radius={14} />
            </View>
            <View className="flex-1">
              <Skeleton height={FACT_HEIGHT} radius={14} />
            </View>
          </View>
          <Skeleton height={FACT_HEIGHT} radius={14} />
        </View>
        <Cues />
      </View>
    </SkeletonScreen>
  );
}

/** What only the catalog knows, while the plan already shows the name and the numbers. */
export function MovementRestSkeleton() {
  return (
    <SkeletonScreen>
      {/* The equipment closes the group of numbers right above, 12 under them. */}
      <View className="-mt-3">
        <Skeleton height={FACT_HEIGHT} radius={14} />
      </View>
      <Cues />
    </SkeletonScreen>
  );
}

function Cues() {
  return (
    <View className="gap-2">
      <View className="h-[18px] justify-center">
        <Skeleton width={80} height={12} />
      </View>
      <View className="gap-2 rounded-lg bg-surface p-4">
        {(['80%', '64%', '72%'] as const).map((width) => (
          <View key={width} className="h-[22px] justify-center">
            <Skeleton width={width} height={14} tone="muted" />
          </View>
        ))}
      </View>
    </View>
  );
}
