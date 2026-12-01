import { View } from 'react-native';

import { Skeleton, SkeletonRow, SkeletonScreen } from '@/components/ui/skeleton';

const DAYS = [0, 1, 2, 3, 4, 5, 6];

/** Hoje while the plan loads: the week strip, the week's workouts and today's card. */
export function TodaySkeleton() {
  return (
    <SkeletonScreen>
      <View className="gap-4">
        <View className="flex-row justify-between">
          <Skeleton width={110} height={14} />
          <Skeleton width={84} height={14} />
        </View>
        <View className="flex-row justify-between">
          {DAYS.map((day) => (
            <View key={day} className="items-center gap-2.5">
              <Skeleton width={12} height={12} radius={4} />
              <Skeleton width={40} height={40} radius={20} />
            </View>
          ))}
        </View>
      </View>

      <View className="gap-3">
        <Skeleton width={130} height={14} />
        <View className="flex-row gap-3 overflow-hidden">
          <Skeleton width={208} height={122} radius={20} />
          <Skeleton width={208} height={122} radius={20} />
        </View>
      </View>

      <View className="gap-3">
        <Skeleton width={110} height={14} />
        <View className="gap-4 rounded-lg bg-surface p-4">
          <View className="flex-row items-center gap-4">
            <Skeleton width={46} height={46} radius={14} tone="muted" />
            <View className="flex-1 gap-2">
              <Skeleton width="60%" height={18} tone="muted" />
              <Skeleton width="35%" height={12} tone="muted" />
            </View>
          </View>
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
          <Skeleton height={52} radius={14} tone="muted" />
        </View>
      </View>
    </SkeletonScreen>
  );
}
