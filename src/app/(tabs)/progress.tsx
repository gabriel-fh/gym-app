import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { strings } from '@/strings';

export default function ProgressScreen() {
  return (
    <Screen title={strings.tabs.progress}>
      <EmptyState
        icon="chart-line"
        title={strings.soon.progressTitle}
        body={strings.soon.progressBody}
        items={[
          { icon: 'trending-up', text: strings.soon.progressItemA },
          { icon: 'stairs-up', text: strings.soon.progressItemB },
          { icon: 'fire', text: strings.soon.progressItemC },
        ]}
      />
    </Screen>
  );
}
