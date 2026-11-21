import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useState } from 'react';
import { View } from 'react-native';

import { Mark } from '@/components/brand/mark';
import { Button } from '@/components/ui/button';
import { Choice } from '@/components/ui/choice';
import { IconBadge } from '@/components/ui/icon-badge';
import { List } from '@/components/ui/reacticx/primitives/list';
import { Screen } from '@/components/ui/screen';
import { Body, Caption, Label, Muted } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { parseSettings } from '@/features/settings/settings';
import {
  getThemePreference,
  setThemePreference,
  type ThemePreference,
} from '@/features/settings/theme-preference';
import { useToday } from '@/features/today/use-today';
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
  const [theme, setTheme] = useState<ThemePreference>(getThemePreference);
  const today = useToday(session?.user.id);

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
          <Label>{strings.today.phase}</Label>
          <Body className="font-medium" numberOfLines={1}>
            {today.data?.program?.name ?? strings.profile.noPhase}
          </Body>
          {today.data?.program && today.data.weekNumber ? (
            <Caption>
              {strings.today.weekOf
                .replace('%s', String(today.data.weekNumber))
                .replace('%s', String(today.data.program.weeks))}
            </Caption>
          ) : null}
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
                <List.Item.Title>{strings.profile.name}</List.Item.Title>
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
                <List.Item.Title>{strings.profile.equipment}</List.Item.Title>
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

        <List.Section>
          <List.Section.Title>{strings.profile.account}</List.Section.Title>
          <List.Section.Content>
            <List.Item>
              <List.Item.Icon>
                <IconBadge name="email-outline" size={28} />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.auth.email}</List.Item.Title>
                <List.Item.Subtitle numberOfLines={1}>
                  {session?.user.email ?? '-'}
                </List.Item.Subtitle>
              </List.Item.Content>
            </List.Item>
            <List.Separator />
            <List.Item>
              <List.Item.Icon>
                <IconBadge name="calendar-outline" size={28} />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.profile.memberSince}</List.Item.Title>
              </List.Item.Content>
              <List.Item.Value>
                {profile?.created_at
                  ? format(new Date(profile.created_at), 'dd/MM/yyyy', { locale: ptBR })
                  : '-'}
              </List.Item.Value>
            </List.Item>
          </List.Section.Content>
        </List.Section>
      </List>

      <View className="gap-3">
        <Label>{strings.profile.appearance}</Label>
        <Choice
          label={strings.profile.appearance}
          options={[
            { value: 'system', label: strings.onboarding.themeSystem, icon: 'cellphone-cog' },
            { value: 'dark', label: strings.onboarding.themeDark, icon: 'weather-night' },
            { value: 'light', label: strings.onboarding.themeLight, icon: 'white-balance-sunny' },
          ]}
          selected={[theme]}
          columns={1}
          onToggle={(value) => {
            setTheme(value);
            setThemePreference(value);
          }}
        />
      </View>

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
