import { useState } from 'react';
import { View } from 'react-native';

import { Mark } from '@/components/brand/mark';
import { Button } from '@/components/ui/button';
import { IconBadge } from '@/components/ui/icon-badge';
import { List } from '@/components/ui/reacticx/primitives/list';
import { Screen } from '@/components/ui/screen';
import { Body, Muted, SectionLabel } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { parseSettings } from '@/features/settings/settings';
import { scheduleTestAlarm } from '@/lib/notifications';
import { strings } from '@/strings';
import { useScheme, useThemeColors } from '@/theme';

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}

export default function ProfileScreen() {
  const { session, profile, signOut } = useSession();
  const scheme = useScheme();
  const colors = useThemeColors();
  const [tested, setTested] = useState(false);

  const settings = parseSettings(profile?.settings);
  const reminder = `${pad(settings.reminderHour)}:${pad(settings.reminderMinute)}`;
  const name = profile?.display_name?.trim() || strings.tabs.profile;

  return (
    <Screen title={name} subtitle={session?.user.email ?? undefined}>
      <View className="flex-row items-center gap-4 rounded-md border border-border bg-surface p-5">
        <View className="h-14 w-14 items-center justify-center rounded-sm bg-surface-muted">
          <Mark size={30} bars={colors.text} stroke={colors.accent} />
        </View>
        <View className="flex-1 gap-1">
          <SectionLabel>{strings.profile.memberSince}</SectionLabel>
          <Body className="font-medium">
            {profile?.created_at ? profile.created_at.slice(0, 10) : '-'}
          </Body>
        </View>
      </View>

      <List theme={scheme}>
        <List.Section>
          <List.Section.Title>{strings.profile.aboutYou}</List.Section.Title>
          <List.Section.Content>
            <List.Item>
              <List.Item.Icon>
                <IconBadge name="account-outline" size={28} />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.onboarding.displayName}</List.Item.Title>
              </List.Item.Content>
              <List.Item.Value>{profile?.display_name ?? '-'}</List.Item.Value>
            </List.Item>
            <List.Separator />
            <List.Item>
              <List.Item.Icon>
                <IconBadge name="human-male-height" size={28} />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.profile.height}</List.Item.Title>
              </List.Item.Content>
              <List.Item.Value>
                {profile?.height_cm ? `${profile.height_cm} cm` : '-'}
              </List.Item.Value>
            </List.Item>
            <List.Separator />
            <List.Item>
              <List.Item.Icon>
                <IconBadge name="dumbbell" size={28} />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.onboarding.equipmentTitle}</List.Item.Title>
                <List.Item.Subtitle numberOfLines={2}>
                  {profile?.equipment.length ? profile.equipment.join(', ') : '-'}
                </List.Item.Subtitle>
              </List.Item.Content>
            </List.Item>
          </List.Section.Content>
        </List.Section>

        <List.Section>
          <List.Section.Title>{strings.profile.alarm}</List.Section.Title>
          <List.Section.Content>
            <List.Item>
              <List.Item.Icon>
                <IconBadge name="bell-outline" size={28} />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.onboarding.reminderTime}</List.Item.Title>
              </List.Item.Content>
              <List.Item.Value>{reminder}</List.Item.Value>
            </List.Item>
            <List.Separator />
            <List.Item
              onPress={async () => {
                await scheduleTestAlarm(settings.restSound);
                setTested(true);
              }}
            >
              <List.Item.Icon>
                <IconBadge name="alarm-check" size={28} accent />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.onboarding.testAlarm}</List.Item.Title>
                <List.Item.Subtitle>
                  {tested ? strings.onboarding.testAlarmScheduled : strings.profile.testAlarmHint}
                </List.Item.Subtitle>
              </List.Item.Content>
              <List.Item.Chevron />
            </List.Item>
          </List.Section.Content>
          <List.Section.Footer>{strings.profile.settingsLater}</List.Section.Footer>
        </List.Section>
      </List>

      <View className="gap-3 pt-2">
        <Button
          label={strings.auth.signOut}
          variant="danger"
          size="md"
          icon="logout"
          onPress={signOut}
        />
        <Muted className="text-center text-sm">{strings.app.name}</Muted>
      </View>
    </Screen>
  );
}
