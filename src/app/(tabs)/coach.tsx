import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { strings } from '@/strings';

export default function CoachScreen() {
  return (
    <Screen title={strings.tabs.coach}>
      <EmptyState
        icon="message-text-outline"
        title={strings.soon.coachTitle}
        body={strings.soon.coachBody}
        items={[
          { icon: 'comment-question-outline', text: strings.soon.coachItemA },
          { icon: 'file-document-outline', text: strings.soon.coachItemB },
          { icon: 'clipboard-check-outline', text: strings.soon.coachItemC },
        ]}
      />
    </Screen>
  );
}
