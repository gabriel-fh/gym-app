import { View } from 'react-native';

import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';

/** Three notes as the list draws them: what became of it, two lines of text and the date. */
export function BugsSkeleton() {
  return (
    <SkeletonScreen>
      <View className="gap-3">
        {[0, 1, 2].map((note) => (
          <View key={note} className="gap-2 rounded-lg bg-surface p-4">
            <View className="h-[18px] flex-row items-center justify-between">
              <Skeleton width={56} height={12} tone="muted" />
              <Skeleton width={88} height={12} tone="muted" />
            </View>
            <View className="h-11 justify-around">
              <Skeleton width="92%" height={14} tone="muted" />
              <Skeleton width="60%" height={14} tone="muted" />
            </View>
            <View className="h-[18px] justify-center">
              <Skeleton width={136} height={12} tone="muted" />
            </View>
          </View>
        ))}
      </View>
    </SkeletonScreen>
  );
}
