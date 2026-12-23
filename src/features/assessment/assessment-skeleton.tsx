import { View } from 'react-native';

import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';

/** How many tests each block holds, as the phases so far ask for them. */
const GROUPS = [1, 3, 4];

/** The assessment while it loads: how to measure, then the tests in their blocks. */
export function AssessmentSkeleton() {
  return (
    <SkeletonScreen>
      <View className="gap-1">
        <View className="h-6 justify-center">
          <Skeleton width={104} height={16} />
        </View>
        <View className="h-[44px] justify-around">
          <Skeleton width="94%" height={14} />
          <Skeleton width="68%" height={14} />
        </View>
      </View>

      <View className="gap-2.5">
        <View className="h-[18px] justify-center">
          <Skeleton width="88%" height={12} />
        </View>

        <View className="gap-5">
          {GROUPS.map((rows, group) => (
            <View key={group} className="gap-2">
              {group > 0 ? (
                <View className="h-[18px] justify-center">
                  <Skeleton width={184} height={12} />
                </View>
              ) : null}

              <View className="rounded-lg bg-surface px-4 py-1">
                {Array.from({ length: rows }, (_, row) => (
                  <View key={row} className="h-16 flex-row items-center justify-between gap-3">
                    <Skeleton width={row % 2 === 0 ? 116 : 88} height={14} tone="muted" />
                    <Skeleton width={112} height={48} tone="muted" />
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>
      </View>
    </SkeletonScreen>
  );
}
