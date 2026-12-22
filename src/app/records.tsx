import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Back } from '@/components/ui/back';
import { Screen } from '@/components/ui/screen';
import { Body, Caption } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { useProgress } from '@/features/progress/use-progress';
import { RECORD_UNIT } from '@/features/progress/history';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

/** The best single set of each movement, which is the one number a lifter quotes. */
export default function RecordsScreen() {
  const { session } = useSession();
  const colors = useThemeColors();
  const progress = useProgress(session?.user.id);
  const records = progress.data?.records ?? [];
  const lineOf = progress.data?.lineOf ?? {};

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
            <Pressable
              key={record.exerciseId}
              accessibilityRole="button"
              accessibilityLabel={`${record.name}, ${record.best} ${RECORD_UNIT[record.unit]}`}
              // A movement the plan no longer has keeps its record and has no page to open.
              disabled={!lineOf[record.exerciseId]}
              onPress={() =>
                router.push({
                  pathname: '/movement/[id]',
                  params: { id: lineOf[record.exerciseId] },
                })
              }
              className="min-h-11 flex-row items-center gap-3 py-2 active:opacity-70"
            >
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
                <Caption>{RECORD_UNIT[record.unit]}</Caption>
              </View>

              <MaterialCommunityIcons
                name="chevron-right"
                size={20}
                color={lineOf[record.exerciseId] ? colors.textMuted : 'transparent'}
              />
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}
