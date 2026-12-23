import { View } from 'react-native';

import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';
import { radius } from '@/theme/tokens';

/** Width of each line of the two answers, the last one cut short as text ends. */
const ANSWERS = [
  ['96%', '90%', '98%', '42%'],
  ['92%', '97%', '64%'],
] as const;

/** A saved conversation while it is read: a question on the right, the answer on the page. */
export function ConversationSkeleton() {
  return (
    <SkeletonScreen>
      {ANSWERS.map((lines, index) => (
        <View key={index} className="gap-3.5">
          <View className="items-end">
            <Skeleton
              width={index === 0 ? '78%' : '64%'}
              height={index === 0 ? 66 : 44}
              radius={radius.lg}
            />
          </View>
          <View>
            {lines.map((width) => (
              <View key={width} className="h-[22px] justify-center">
                <Skeleton width={width} height={14} />
              </View>
            ))}
          </View>
        </View>
      ))}
    </SkeletonScreen>
  );
}

/** The ready questions while the numbers they come from are read, in the card they fill. */
export function QuestionsSkeleton() {
  return (
    <SkeletonScreen>
      <View className="rounded-lg bg-surface px-4">
        {(['88%', '80%', '66%'] as const).map((width, index) => (
          <View
            key={width}
            className={`h-14 justify-center ${index > 0 ? 'border-t border-border' : ''}`}
          >
            <Skeleton width={width} height={14} tone="muted" />
          </View>
        ))}
      </View>
    </SkeletonScreen>
  );
}

/** The list of conversations: a title and when it was last spoken in, row by row. */
export function ThreadsSkeleton() {
  return (
    <SkeletonScreen>
      <View className="gap-1">
        {(['72%', '58%', '80%', '64%', '70%'] as const).map((width) => (
          <View key={width} className="h-[62px] justify-center gap-2 px-3.5">
            <Skeleton width={width} height={14} tone="muted" />
            <Skeleton width={64} height={12} tone="muted" />
          </View>
        ))}
      </View>
    </SkeletonScreen>
  );
}
