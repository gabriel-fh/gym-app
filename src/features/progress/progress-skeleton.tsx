import { View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';
import { radius } from '@/theme/tokens';

import { TextBone } from './text-bone';

const DAYS = [0, 1, 2, 3, 4, 5, 6];
const EXERCISES = [0, 1, 2];
const BARS = [88, 58, 58, 58, 60, 60, 60, 66, 66];

/** Corpo while it loads: the status, the week, the phase, the last workout and the bar. */
export function ProgressSkeleton() {
  return (
    <SkeletonScreen>
      <View className="gap-3">
        <View className="gap-0.5">
          <TextBone width={140} step="headline" tone="surface" />
          <TextBone width="65%" step="caption" tone="surface" />
        </View>

        <View className="flex-row justify-between">
          {DAYS.map((day) => (
            <View key={day} className="items-center gap-2">
              <TextBone width={12} step="caption" tone="surface" />
              <Skeleton width={36} height={36} radius={18} />
              <TextBone width={12} step="caption" tone="surface" />
            </View>
          ))}
        </View>

        <View className="gap-2.5 pt-1.5">
          <View className="flex-row justify-between">
            <TextBone width={150} tone="surface" />
            <TextBone width={110} tone="surface" />
          </View>
          <Skeleton height={8} radius={4} />
        </View>
      </View>

      <View className="rounded-lg bg-surface px-4 pb-1.5 pt-4">
        <View className="flex-row items-center justify-between">
          <TextBone width={140} step="headline" />
          <Skeleton width={156} height={48} radius={radius.md} tone="muted" />
        </View>
        <View className="pt-1">
          <TextBone width="75%" step="caption" />
        </View>
        <View className="pt-1.5">
          {EXERCISES.map((exercise) => (
            <View key={exercise} className="py-2.5">
              <TextBone width="60%" />
              <TextBone width="85%" />
            </View>
          ))}
        </View>
      </View>

      <Card>
        <View className="gap-0.5">
          <TextBone width={80} step="headline" />
          <TextBone width="80%" step="caption" />
        </View>
        <Skeleton height={24} radius={2} tone="muted" />
        <View className="h-[120px] flex-row items-end gap-1.5">
          {BARS.map((height, index) => (
            <View key={index} className="flex-1">
              <Skeleton height={height} radius={3} tone="muted" />
            </View>
          ))}
        </View>
      </Card>
    </SkeletonScreen>
  );
}
