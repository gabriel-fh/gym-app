import { View } from 'react-native';

import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';

/** A movement opened from nowhere that knows it yet: picture, name and the day's numbers. */
export function MovementSkeleton({ headerHeight }: { headerHeight: number }) {
  return (
    <SkeletonScreen>
      <Skeleton height={headerHeight} radius={20} />
      <Skeleton width="65%" height={28} />
      <View className="flex-row gap-3">
        <View className="flex-1">
          <Skeleton height={78} radius={20} />
        </View>
        <View className="flex-1">
          <Skeleton height={78} radius={20} />
        </View>
      </View>
      <Skeleton height={78} radius={20} />
    </SkeletonScreen>
  );
}
