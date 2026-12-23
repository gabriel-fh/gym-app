import { View } from 'react-native';

import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';
import { TextBone } from '@/features/progress/text-bone';
import { radius } from '@/theme/tokens';

import { RATINGS } from './energy';

const DAYS = [0, 1, 2, 3, 4, 5, 6];

/** Energia while it loads: a habit with its week and its button, and the four bars. */
export function EnergySkeleton() {
  return (
    <SkeletonScreen>
      <View className="gap-4 rounded-lg bg-surface p-4">
        <View className="gap-0.5">
          <TextBone width={80} step="headline" />
          <TextBone width="75%" step="caption" />
        </View>
        <TextBone width={130} />
        <View className="flex-row">
          {DAYS.map((day) => (
            <View key={day} className="flex-1 items-center gap-2">
              <TextBone width={12} step="caption" />
              <Skeleton width={32} height={33} radius={3} tone="muted" />
            </View>
          ))}
        </View>
        <View className="flex-row items-center justify-between">
          <TextBone width={110} />
          <Skeleton width={120} height={48} radius={radius.md} tone="muted" />
        </View>
      </View>

      <View className="gap-4 rounded-lg bg-surface p-4">
        <View className="gap-0.5">
          <TextBone width={180} step="headline" />
          <TextBone width="100%" step="caption" />
          <TextBone width="50%" step="caption" />
        </View>
        <View style={{ gap: 18 }}>
          {RATINGS.map((rating) => (
            <View key={rating} className="gap-2">
              <TextBone width={80} />
              <Skeleton height={44} radius={radius.md} tone="muted" />
            </View>
          ))}
        </View>
      </View>
    </SkeletonScreen>
  );
}
