import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { strings } from '@/strings';

export default function CalendarScreen() {
  return (
    <Screen title={strings.tabs.calendar}>
      <EmptyState
        icon="calendar-month-outline"
        title={strings.soon.calendarTitle}
        body={strings.soon.calendarBody}
        items={[
          { icon: 'alpha-a-box-outline', text: strings.soon.calendarItemA },
          { icon: 'pencil-outline', text: strings.soon.calendarItemB },
          { icon: 'flag-checkered', text: strings.soon.calendarItemC },
        ]}
      />
    </Screen>
  );
}
