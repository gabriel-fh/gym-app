import { View } from 'react-native';

import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';

const ROWS = [0, 1, 2, 3, 4];

/** The assessment while it loads: one line per test, its name and the field beside it. */
export function AssessmentSkeleton() {
  return (
    <SkeletonScreen>
      <Skeleton width="80%" height={12} />
      <View className="gap-4 rounded-lg bg-surface px-4 py-4">
        {ROWS.map((row) => (
          <View key={row} className="flex-row items-center gap-3">
            <View className="flex-1 gap-2">
              <Skeleton width="60%" height={14} tone="muted" />
              <Skeleton width="35%" height={12} tone="muted" />
            </View>
            <Skeleton width={88} height={44} radius={14} tone="muted" />
          </View>
        ))}
      </View>
    </SkeletonScreen>
  );
}
