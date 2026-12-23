import { View } from 'react-native';

import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';
import { radius } from '@/theme/tokens';

/** A bone centred in the line of text it stands for, so the page keeps its height. */
function Line({
  width,
  height,
  bone = 14,
  tone = 'surface',
}: {
  width: number | `${number}%`;
  height: number;
  bone?: number;
  tone?: 'surface' | 'muted';
}) {
  return (
    <View style={{ height }} className="justify-center">
      <Skeleton width={width} height={bone} tone={tone} />
    </View>
  );
}

/** The phase while it loads: its dates, the goal, the weeks behind and the one in force. */
export function PhaseSkeleton() {
  return (
    <SkeletonScreen>
      {/* The dates stand under the title, inside the air the header leaves. */}
      <View className="-mt-4">
        <Line width={104} height={22} />
      </View>

      <View className="gap-1">
        <Line width={84} height={24} bone={16} />
        <View>
          <Line width="94%" height={22} />
          <Line width="68%" height={22} />
        </View>
      </View>

      <View className="gap-3">
        <View className="gap-0.5">
          <Line width={92} height={24} bone={16} />
          <Line width="70%" height={18} bone={12} />
        </View>

        <View>
          {[0, 1, 2].map((week) => (
            <View key={week} className="h-11 flex-row items-center justify-between px-4">
              <Skeleton width={76} height={14} />
              <Skeleton width={70} height={14} />
            </View>
          ))}

          <View className="mt-2 gap-5 rounded-lg bg-surface p-4">
            <View className="h-6 flex-row items-center justify-between">
              <Skeleton width={96} height={16} tone="muted" />
              <Skeleton width={70} height={14} tone="muted" />
            </View>

            <View className="gap-3">
              <Line width={48} height={22} tone="muted" />
              {(['82%', '70%'] as const).map((width) => (
                <View key={width} className="flex-row items-center gap-4">
                  <View className="flex-1">
                    <Skeleton width={width} height={14} tone="muted" />
                  </View>
                  <Skeleton width={118} height={48} radius={radius.md} tone="muted" />
                </View>
              ))}
            </View>
          </View>
        </View>
      </View>
    </SkeletonScreen>
  );
}

/** One note of the diary while the list is read: its day over its first line. */
export function NotesSkeleton() {
  return (
    <SkeletonScreen>
      <View className="gap-0.5">
        <Line width={36} height={18} bone={12} />
        <Line width="76%" height={22} />
      </View>
    </SkeletonScreen>
  );
}
