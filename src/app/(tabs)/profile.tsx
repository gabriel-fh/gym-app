import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { useSession } from '@/features/auth/session-provider';
import { parseSettings } from '@/features/settings/settings';
import { scheduleTestAlarm } from '@/lib/notifications';
import { strings } from '@/strings';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-baseline justify-between gap-4 border-b border-border py-4">
      <Text className="font-medium text-base text-text-muted">{label}</Text>
      <Text className="shrink font-sans text-lg text-text">{value}</Text>
    </View>
  );
}

export default function ProfileScreen() {
  const { session, profile, signOut } = useSession();
  const [tested, setTested] = useState(false);

  const settings = parseSettings(profile?.settings);
  const reminder = `${settings.reminderHour.toString().padStart(2, '0')}:${settings.reminderMinute
    .toString()
    .padStart(2, '0')}`;

  return (
    <Screen
      title={strings.tabs.profile}
      footer={<Button label={strings.auth.signOut} variant="secondary" onPress={signOut} />}
    >
      <View>
        <Row label={strings.auth.email} value={session?.user.email ?? ''} />
        <Row label={strings.onboarding.displayName} value={profile?.display_name ?? '-'} />
        <Row
          label={strings.onboarding.heightCm}
          value={profile?.height_cm ? `${profile.height_cm}` : '-'}
        />
        <Row
          label={strings.onboarding.equipmentTitle}
          value={profile?.equipment.length ? profile.equipment.join(', ') : '-'}
        />
        <Row label={strings.onboarding.reminderTime} value={reminder} />
      </View>

      <Button
        label={strings.onboarding.testAlarm}
        variant="secondary"
        onPress={async () => {
          await scheduleTestAlarm(settings.restSound);
          setTested(true);
        }}
      />

      {tested ? (
        <Text accessibilityLiveRegion="polite" className="font-medium text-base text-text-muted">
          {strings.onboarding.testAlarmScheduled}
        </Text>
      ) : null}
    </Screen>
  );
}
