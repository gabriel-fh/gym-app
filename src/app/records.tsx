import { Text, View } from 'react-native';

import { Back } from '@/components/ui/back';
import { Screen } from '@/components/ui/screen';
import { Body, Caption } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { useProgress } from '@/features/progress/use-progress';
import type { Record_ } from '@/features/progress/model';
import { strings } from '@/strings';
import { typeScale } from '@/theme/tokens';

const UNIT: Record<Record_['unit'], string> = {
  reps: strings.assessment.unitReps,
  seconds: strings.assessment.unitSeconds,
  kg: strings.assessment.unitKg,
};

/** The best single set of each movement, which is the one number a lifter quotes. */
export default function RecordsScreen() {
  const { session } = useSession();
  const progress = useProgress(session?.user.id);
  const records = progress.data?.records ?? [];

  return (
    <Screen
      title={strings.progress.records}
      subtitle={strings.progress.recordsHint}
      above={<Back />}
    >
      {records.length === 0 ? (
        <Caption>{strings.progress.noRecords}</Caption>
      ) : (
        <View className="gap-1 rounded-lg bg-surface px-4 py-2">
          {records.map((record) => (
            <View key={record.exerciseId} className="flex-row items-center gap-3 py-2">
              <Body numberOfLines={1} className="min-w-0 flex-1">
                {record.name}
              </Body>

              <Text
                style={{ fontSize: typeScale.body.size, fontVariant: ['tabular-nums'] }}
                className="font-semibold text-text"
              >
                {record.best}
              </Text>

              <View style={{ width: 34 }}>
                <Caption>{UNIT[record.unit]}</Caption>
              </View>
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}
