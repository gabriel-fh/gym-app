import { View } from 'react-native';

import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';

const BARS = [46, 70, 58, 88, 64, 96, 78, 110];

function TileSkeleton() {
  return (
    <View className="flex-1 gap-2.5 rounded-lg bg-surface p-4">
      <Skeleton width="55%" height={12} tone="muted" />
      <Skeleton width={44} height={28} tone="muted" />
      <Skeleton width="70%" height={12} tone="muted" />
    </View>
  );
}

/** Progresso while it loads: the two counts, the ladder and a chart, inside their cards. */
export function ProgressSkeleton() {
  return (
    <SkeletonScreen>
      <View className="flex-row gap-3">
        <TileSkeleton />
        <TileSkeleton />
      </View>

      <View className="gap-4 rounded-lg bg-surface p-4">
        <View className="gap-2">
          <Skeleton width={90} height={14} tone="muted" />
          <Skeleton width="80%" height={12} tone="muted" />
        </View>
        {/* The ladder is a half gauge: a circle cut at its middle. */}
        <View className="items-center">
          <View style={{ height: 100, overflow: 'hidden' }}>
            <Skeleton width={200} height={200} radius={100} tone="muted" />
          </View>
        </View>
      </View>

      <View className="gap-4 rounded-lg bg-surface p-4">
        <Skeleton width={120} height={14} tone="muted" />
        <View className="h-28 flex-row items-end justify-between">
          {BARS.map((height, index) => (
            <Skeleton key={index} width={22} height={height} radius={6} tone="muted" />
          ))}
        </View>
      </View>
    </SkeletonScreen>
  );
}
