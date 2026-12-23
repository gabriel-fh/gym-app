import { View } from 'react-native';

import { Skeleton, SkeletonRow, SkeletonScreen } from '@/components/ui/skeleton';

const DAYS = [0, 1, 2, 3, 4, 5, 6];

/** Hoje while the plan loads: the week strip, today's card and the other workouts. */
export function TodaySkeleton() {
  return (
    <SkeletonScreen>
      <View className="-mt-3 gap-1">
        <View className="min-h-11 flex-row items-center justify-between">
          <Skeleton width={96} height={14} />
          <Skeleton width={104} height={14} />
        </View>
        <View className="flex-row justify-between">
          {DAYS.map((day) => (
            <View key={day} className="items-center gap-2 pb-[26px]">
              <View className="h-[18px] justify-center">
                <Skeleton width={12} height={12} radius={4} />
              </View>
              <Skeleton width={36} height={36} radius={18} />
            </View>
          ))}
        </View>
      </View>

      <View className="gap-3">
        <View className="h-[18px] justify-center">
          <Skeleton width={96} height={13} />
        </View>
        <View className="gap-4 rounded-lg bg-surface p-4">
          <View className="flex-row items-center gap-3.5">
            <Skeleton width={48} height={48} radius={8} tone="muted" />
            <View className="flex-1 gap-2">
              <Skeleton width="60%" height={18} tone="muted" />
              <Skeleton width="45%" height={12} tone="muted" />
            </View>
          </View>
          <View className="gap-3.5">
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
            <View className="h-11 justify-center pl-[62px]">
              <Skeleton width={130} height={14} tone="muted" />
            </View>
          </View>
          <View className="h-14 flex-row items-center justify-between">
            <Skeleton width={112} height={14} tone="muted" />
            <Skeleton width={155} height={56} radius={14} tone="muted" />
          </View>
        </View>
      </View>

      <View className="gap-3">
        <View className="h-[18px] justify-center">
          <Skeleton width={104} height={13} />
        </View>
        <View className="flex-row gap-3">
          <Skeleton width={184} height={122} radius={20} />
          <Skeleton width={184} height={122} radius={20} />
        </View>
      </View>
    </SkeletonScreen>
  );
}
