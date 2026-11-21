import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { strings } from '@/strings';

export default function CoachScreen() {
  return (
    <Screen title={strings.tabs.coach}>
      <EmptyState
        title={strings.soon.coachTitle}
        body={strings.soon.coachBody}
        items={[
          strings.soon.coachItemA,
          strings.soon.coachItemB,
          strings.soon.coachItemC,
        ]}
      />
    </Screen>
  );
}
