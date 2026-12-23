import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Back } from '@/components/ui/back';
import { Screen } from '@/components/ui/screen';
import { SkeletonScreen } from '@/components/ui/skeleton';
import { Body, Caption, Muted } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { RECORD_UNIT } from '@/features/progress/history';
import { LoadFailed } from '@/features/progress/load-failed';
import { TextBone } from '@/features/progress/text-bone';
import { useProgress } from '@/features/progress/use-progress';
import { writeDecimal } from '@/lib/decimal';
import { isWaiting } from '@/lib/is-waiting';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

const ROW = 'min-h-[50px] flex-row items-center gap-3 px-4 py-2';

const BONES = ['62%', '48%', '70%', '40%', '56%', '66%', '44%', '58%'] as const;

function RecordsSkeleton() {
  return (
    <SkeletonScreen>
      <View>
        {BONES.map((width) => (
          <View key={width} className={ROW}>
            <View className="flex-1">
              <TextBone width={width} tone="surface" />
            </View>
            <TextBone width={48} tone="surface" />
          </View>
        ))}
      </View>
    </SkeletonScreen>
  );
}

/** The best single set of each movement, which is the one number a lifter quotes. */
export default function RecordsScreen() {
  const { session } = useSession();
  const colors = useThemeColors();
  const progress = useProgress(session?.user.id);
  const data = progress.data;

  return (
    <Screen
      title={strings.progress.records}
      subtitle={strings.progress.recordsHint}
      above={<Back />}
    >
      {!data ? (
        isWaiting(progress) ? (
          <RecordsSkeleton />
        ) : (
          <LoadFailed
            message={strings.progress.loadFailed}
            onRetry={() => void progress.refetch()}
          />
        )
      ) : data.records.length === 0 ? (
        <Muted>{strings.progress.noRecords}</Muted>
      ) : (
        <View>
          {data.records.map((record) => {
            const line = data.lineOf[record.exerciseId];

            return (
              <Pressable
                key={record.exerciseId}
                accessibilityRole="button"
                accessibilityLabel={`${record.name}, ${writeDecimal(record.best)} ${RECORD_UNIT[record.unit]}`}
                // A movement the plan no longer has keeps its record and has no page to open.
                accessibilityState={{ disabled: !line }}
                disabled={!line}
                onPress={() => router.push({ pathname: '/movement/[id]', params: { id: line } })}
                className={`${ROW} active:opacity-70`}
              >
                <Body className="min-w-0 flex-1">{record.name}</Body>

                <Body style={{ fontVariant: ['tabular-nums'] }} className="font-semibold">
                  {writeDecimal(record.best)}
                </Body>

                <View style={{ minWidth: 34 }}>
                  <Caption>{RECORD_UNIT[record.unit]}</Caption>
                </View>

                <MaterialCommunityIcons
                  name="chevron-right"
                  size={22}
                  color={line ? colors.textMuted : 'transparent'}
                />
              </Pressable>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
