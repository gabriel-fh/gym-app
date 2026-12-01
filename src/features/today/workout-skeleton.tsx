import { View } from 'react-native';

import { SkeletonRow, SkeletonScreen } from '@/components/ui/skeleton';

const ROWS = [0, 1, 2, 3, 4, 5];

/** A workout's movements while the plan loads, row for row as the list draws them. */
export function WorkoutSkeleton() {
  return (
    <SkeletonScreen>
      <View className="gap-5 rounded-lg bg-surface p-4">
        {ROWS.map((row) => (
          <SkeletonRow key={row} thumb={56} />
        ))}
      </View>
    </SkeletonScreen>
  );
}
