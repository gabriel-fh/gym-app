import { View } from 'react-native';

import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';

const DAYS = [0, 1, 2, 3, 4, 5, 6];
const BARS = [46, 70, 58, 88, 64, 96, 78, 110];

/** Progresso while it loads: the status, the week, the ladder and the bar columns. */
export function ProgressSkeleton() {
  return (
    <SkeletonScreen>
      <View className="gap-4">
        <View className="gap-2">
          <Skeleton width={180} height={20} tone="muted" />
          <Skeleton width="70%" height={12} tone="muted" />
        </View>

        <View className="flex-row justify-between">
          {DAYS.map((day) => (
            <Skeleton key={day} width={40} height={40} radius={20} tone="muted" />
          ))}
        </View>

        <View className="gap-2">
          <Skeleton width="100%" height={8} radius={4} tone="muted" />
          <Skeleton width={110} height={12} tone="muted" />
        </View>
      </View>

      <View className="gap-4 rounded-lg bg-surface p-4">
        <View className="gap-2">
          <Skeleton width={90} height={14} tone="muted" />
          <Skeleton width="80%" height={12} tone="muted" />
        </View>
        <Skeleton width={70} height={28} tone="muted" />
        <Skeleton width="100%" height={24} radius={2} tone="muted" />
      </View>

      <View className="gap-4 rounded-lg bg-surface p-4">
        <Skeleton width={160} height={14} tone="muted" />
        <View className="h-28 flex-row items-end justify-between">
          {BARS.map((height, index) => (
            <Skeleton key={index} width={22} height={height} radius={4} tone="muted" />
          ))}
        </View>
      </View>
    </SkeletonScreen>
  );
}
