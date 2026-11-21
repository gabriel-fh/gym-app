import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Constants from 'expo-constants';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useState } from 'react';
import { View } from 'react-native';

import { AnimatedThemeToggle } from '@/components/ui/reacticx/micro-interactions/animated-theme-toggle';
import { List } from '@/components/ui/reacticx/primitives/list';
import { Switch } from '@/components/ui/reacticx/primitives/switch';
import { Screen } from '@/components/ui/screen';
import { Body, Caption, Headline, Label } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { parseSettings } from '@/features/settings/settings';
import {
  getThemePreference,
  setThemePreference,
  type ThemePreference,
} from '@/features/settings/theme-preference';
import { useToday } from '@/features/today/use-today';
import { fromLocalDate } from '@/lib/local-date';
import { scheduleTestAlarm } from '@/lib/notifications';
import { strings } from '@/strings';
import { useScheme, useThemeColors } from '@/theme';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}

/**
 * A drawn glyph in the row's icon slot. The round filled tile that used to sit here
 * made every row 72 dp tall and said nothing the label did not already say.
 */
function RowIcon({ name }: { name: IconName }) {
  const colors = useThemeColors();
  return <MaterialCommunityIcons name={name} size={19} color={colors.textMuted} />;
}

export default function ProfileScreen() {
  const { session, profile, signOut } = useSession();
  const scheme = useScheme();
  const colors = useThemeColors();
  const [tested, setTested] = useState(false);
  const [preference, setPreference] = useState<ThemePreference>(getThemePreference);
  const today = useToday(session?.user.id);

  const settings = parseSettings(profile?.settings);
  const reminder = `${pad(settings.reminderHour)}:${pad(settings.reminderMinute)}`;
  const program = today.data?.program ?? null;
  const followsSystem = preference === 'system';

  const applyTheme = (next: ThemePreference) => {
    setPreference(next);
    setThemePreference(next);
  };

  const span = program
    ? `${format(fromLocalDate(program.starts_on), "d 'de' MMM", { locale: ptBR })} a ${format(
        fromLocalDate(program.ends_on),
        "d 'de' MMM",
        { locale: ptBR },
      )}`
    : null;

  return (
    <Screen title={strings.tabs.profile}>
      <View className="gap-1.5 rounded-lg bg-surface p-4">
        <Label>{strings.today.phase}</Label>

        <Headline numberOfLines={2}>{program?.name ?? strings.profile.noPhase}</Headline>

        {program ? (
          <View className="flex-row items-baseline justify-between gap-4 pt-1.5">
            <Body style={{ fontVariant: ['tabular-nums'] }}>
              {strings.today.weekOf
                .replace('%s', String(today.data?.weekNumber ?? 1))
                .replace('%s', String(program.weeks))}
            </Body>
            <Caption>{span}</Caption>
          </View>
        ) : null}
      </View>

      <List theme={scheme}>
        <List.Section>
          <List.Section.Title>{strings.profile.aboutYou}</List.Section.Title>
          <List.Section.Content>
            <List.Item>
              <List.Item.Icon>
                <RowIcon name="account-outline" />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.profile.name}</List.Item.Title>
              </List.Item.Content>
              <List.Item.Value>{profile?.display_name ?? '-'}</List.Item.Value>
            </List.Item>
            <List.Separator />
            <List.Item>
              <List.Item.Icon>
                <RowIcon name="human-male-height" />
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
                <RowIcon name="dumbbell" />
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
                <RowIcon name="bell-outline" />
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
                <RowIcon name="alarm-check" />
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
        </List.Section>

        <List.Section>
          <List.Section.Title>{strings.profile.appearance}</List.Section.Title>
          <List.Section.Content>
            <List.Item>
              <List.Item.Icon>
                <RowIcon name="theme-light-dark" />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.profile.followSystem}</List.Item.Title>
                <List.Item.Subtitle numberOfLines={2}>
                  {strings.profile.followSystemHint}
                </List.Item.Subtitle>
              </List.Item.Content>
              <Switch
                size="sm"
                checked={followsSystem}
                onCheckedChange={(checked) => applyTheme(checked ? 'system' : scheme)}
                theme={scheme}
                trackColor={colors.accentFill}
                testID="follow-system"
              />
            </List.Item>

            {followsSystem ? null : (
              <>
                <List.Separator />
                <List.Item>
                  <List.Item.Icon>
                    <RowIcon name="brightness-6" />
                  </List.Item.Icon>
                  <List.Item.Content>
                    <List.Item.Title>
                      {preference === 'dark'
                        ? strings.onboarding.themeDark
                        : strings.onboarding.themeLight}
                    </List.Item.Title>
                    <List.Item.Subtitle>{strings.profile.themeHint}</List.Item.Subtitle>
                  </List.Item.Content>
                  <AnimatedThemeToggle
                    isDark={preference === 'dark'}
                    onToggle={() => applyTheme(preference === 'dark' ? 'light' : 'dark')}
                    size={22}
                    color={colors.text}
                  />
                </List.Item>
              </>
            )}
          </List.Section.Content>
        </List.Section>

        <List.Section>
          <List.Section.Title>{strings.profile.account}</List.Section.Title>
          <List.Section.Content>
            <List.Item>
              <List.Item.Icon>
                <RowIcon name="email-outline" />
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
                <RowIcon name="calendar-outline" />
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
            <List.Separator />
            <List.Item destructive onPress={signOut}>
              <List.Item.Icon>
                <MaterialCommunityIcons name="logout" size={19} color={colors.danger} />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.auth.signOut}</List.Item.Title>
              </List.Item.Content>
            </List.Item>
          </List.Section.Content>
        </List.Section>
      </List>

      <Caption className="pt-1 text-center">
        {`${strings.app.name} ${Constants.expoConfig?.version ?? ''}`.trim()}
      </Caption>
    </Screen>
  );
}
