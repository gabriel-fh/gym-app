import { View } from 'react-native';

import { Back } from '@/components/ui/back';
import { Screen } from '@/components/ui/screen';
import { Headline, Muted } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { planOn } from '@/features/diet/model';
import { DietNotesSkeleton } from '@/features/diet/diet-skeleton';
import { useDiet } from '@/features/diet/use-diet';
import { useLocalDate } from '@/lib/use-local-date';
import { strings } from '@/strings';

export default function DietRulesScreen() {
  const { session } = useSession();
  const today = useLocalDate();
  const { diet, isLoading } = useDiet(session?.user.id);
  const notes = diet ? planOn(diet.phases, diet.plans, today)?.notes : null;
  const rules = notes
    ? [...strings.diet.ruleList, { title: strings.diet.prep, body: notes }]
    : strings.diet.ruleList;

  return (
    <Screen title={strings.diet.rules} above={<Back />}>
      <View className="gap-6">
        {rules.map((rule) => (
          <View key={rule.title} className="gap-0.5">
            <Headline>{rule.title}</Headline>
            <Muted>{rule.body}</Muted>
          </View>
        ))}
        {isLoading ? <DietNotesSkeleton /> : null}
      </View>
    </Screen>
  );
}
