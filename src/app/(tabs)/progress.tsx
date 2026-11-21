import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { strings } from '@/strings';

export default function ProgressScreen() {
  return (
    <Screen title={strings.tabs.progress}>
      <EmptyState
        title={strings.soon.progressTitle}
        body={strings.soon.progressBody}
        items={[
          strings.soon.progressItemA,
          strings.soon.progressItemB,
          strings.soon.progressItemC,
        ]}
      />
    </Screen>
  );
}
