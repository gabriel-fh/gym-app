import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { strings } from '@/strings';

export default function CalendarScreen() {
  return (
    <Screen title={strings.tabs.calendar}>
      <EmptyState
        title={strings.soon.calendarTitle}
        body={strings.soon.calendarBody}
        items={[
          strings.soon.calendarItemA,
          strings.soon.calendarItemB,
          strings.soon.calendarItemC,
        ]}
      />
    </Screen>
  );
}
