import { View } from 'react-native';

import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';

const WEEKS = [0, 1, 2, 3];

/** The phase while it loads: its goal, then the weeks, each a line of the card. */
export function PhaseSkeleton() {
  return (
    <SkeletonScreen>
      <View className="gap-2.5 rounded-lg bg-surface p-4">
        <Skeleton width={70} height={12} tone="muted" />
        <Skeleton width="85%" height={16} tone="muted" />
        <Skeleton width="55%" height={16} tone="muted" />
      </View>

      <View className="gap-5 rounded-lg bg-surface p-4">
        {WEEKS.map((week) => (
          <View key={week} className="flex-row items-center gap-3.5">
            <Skeleton width={36} height={36} radius={18} tone="muted" />
            <View className="flex-1 gap-2">
              <Skeleton width="45%" height={14} tone="muted" />
              <Skeleton width="70%" height={12} tone="muted" />
            </View>
          </View>
        ))}
      </View>
    </SkeletonScreen>
  );
}
