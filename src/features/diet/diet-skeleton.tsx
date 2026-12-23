import { View, type DimensionValue } from 'react-native';

import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';

import { TIME_WIDTH } from './meal-card';

type Tone = 'surface' | 'muted';

/** One line of text: the bone is the height of the letters, the box the height of the line. */
function Line({
  width,
  box = 22,
  tone = 'muted',
}: {
  width: DimensionValue;
  box?: number;
  tone?: Tone;
}) {
  return (
    <View style={{ height: box }} className="justify-center">
      <Skeleton width={width} height={Math.round(box * 0.64)} tone={tone} />
    </View>
  );
}

function Hour({ tone = 'muted' }: { tone?: Tone }) {
  return (
    <View style={{ width: TIME_WIDTH }}>
      <Line width={38} tone={tone} />
    </View>
  );
}

/** Lines of the clock behind, the meal coming up in full and the one after it. */
function TodayBones() {
  return (
    <SkeletonScreen>
      <View className="gap-2.5">
        <View>
          {[150, 124].map((width) => (
            <View key={width} className="h-11 flex-row items-center px-4">
              <Hour tone="surface" />
              <Line width={width} tone="surface" />
            </View>
          ))}
        </View>

        <View className="rounded-lg bg-surface p-4">
          <View className="flex-row pb-3.5">
            <Hour />
            <View className="flex-1">
              <Line width="40%" box={24} />
              <Line width="65%" />
            </View>
          </View>
          <Skeleton height={128} radius={14} tone="muted" />
          <View className="flex-row gap-0.5 pt-2">
            {[0, 1, 2, 3].map((item) => (
              <View key={item} className="flex-1">
                <Line width="55%" />
                <Line width="70%" />
              </View>
            ))}
          </View>
          <View className="flex-row items-center justify-between pt-3.5">
            <Line width={76} />
            <Skeleton width={111} height={48} radius={14} tone="muted" />
          </View>
        </View>

        <View className="gap-3 rounded-lg bg-surface p-4">
          <View className="flex-row">
            <Hour />
            <View className="flex-1">
              <Line width="35%" />
              <Line width="60%" />
            </View>
          </View>
          <Skeleton height={72} tone="muted" />
        </View>
      </View>
    </SkeletonScreen>
  );
}

const DAYS = [0, 1, 2, 3, 4, 5, 6];

/** Seven closed days, each with the tile, the date and its two meals. */
function WeekBones() {
  return (
    <SkeletonScreen>
      <View className="gap-2.5">
        {DAYS.map((day) => (
          <View key={day} className="rounded-lg bg-surface px-4 pb-3.5">
            <View className="h-14 flex-row items-center">
              <View style={{ width: TIME_WIDTH }}>
                <Skeleton width={34} height={34} tone="muted" />
              </View>
              <Line width={112} />
            </View>
            {['52%', '66%'].map((width) => (
              <View key={width} className="h-[26px] flex-row">
                <Hour />
                <View className="flex-1">
                  <Line width={width as DimensionValue} />
                </View>
              </View>
            ))}
          </View>
        ))}
      </View>
    </SkeletonScreen>
  );
}

const ITEMS = [0, 1, 2, 3, 4, 5, 6, 7];

/** The two totals over the list of what is missing. */
function ShoppingBones() {
  return (
    <SkeletonScreen>
      <View>
        <Line width={140} box={24} tone="surface" />
        <Line width={190} box={18} tone="surface" />
        <View className="flex-row gap-4 pt-3.5">
          {[0, 1].map((total) => (
            <View key={total} className="flex-1 gap-0.5">
              <Line width={88} box={18} tone="surface" />
              <Line width={76} box={24} tone="surface" />
            </View>
          ))}
        </View>
        <View className="pb-2 pt-[22px]">
          <Line width={104} tone="surface" />
        </View>
        <View className="rounded-lg bg-surface pl-4">
          {ITEMS.map((item) => (
            <View key={item} className="h-16 flex-row items-center">
              <View className="flex-1">
                <Line width="52%" box={24} />
                <Line width="68%" />
              </View>
              <Skeleton width={88} height={44} tone="muted" />
              <View className="w-[60px] items-center">
                <Skeleton width={28} height={28} tone="muted" />
              </View>
            </View>
          ))}
        </View>
      </View>
    </SkeletonScreen>
  );
}

const PARTS = { today: TodayBones, week: WeekBones, shopping: ShoppingBones } as const;

/** Each part of the tab while the menu is read, in the shape of what will stand there. */
export function DietSkeleton({ part }: { part: keyof typeof PARTS }) {
  const Bones = PARTS[part];
  return <Bones />;
}

const SLOTS = [0, 1, 2, 3, 4, 5, 6, 7];

/** The switch of the reminders and the hours of the day. */
export function RemindersSkeleton() {
  return (
    <SkeletonScreen>
      <View className="flex-row items-center gap-3 rounded-lg bg-surface px-4 py-3">
        <View className="flex-1">
          <Line width="36%" />
          <Line width="72%" box={18} />
        </View>
        <Skeleton width={40} height={24} radius={12} tone="muted" />
      </View>
      <View className="rounded-lg bg-surface px-4">
        {SLOTS.map((slot) => (
          <View key={slot} className="h-[60px] flex-row items-center justify-between">
            <Line width={96} />
            <Skeleton width={64} height={44} tone="muted" />
          </View>
        ))}
      </View>
    </SkeletonScreen>
  );
}

/** The last of the rules, the one that comes with the menu. */
export function DietNotesSkeleton() {
  return (
    <SkeletonScreen>
      <View>
        <Line width="48%" box={24} tone="surface" />
        <Line width="92%" tone="surface" />
        <Line width="70%" tone="surface" />
      </View>
    </SkeletonScreen>
  );
}
