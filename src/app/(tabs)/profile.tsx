import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import type { BottomSheetModal } from '@gorhom/bottom-sheet';

import { Mark } from '@/components/brand/mark';
import { AnimatedThemeToggle } from '@/components/ui/reacticx/micro-interactions/animated-theme-toggle';
import { List } from '@/components/ui/reacticx/primitives/list';
import { Switch } from '@/components/ui/reacticx/primitives/switch';
import { Screen } from '@/components/ui/screen';
import { Body, Caption, Headline, Label } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { useNoteBug } from '@/features/bugs/use-note-bug';
import { parseSettings } from '@/features/settings/settings';
import {
  getThemePreference,
  setThemePreference,
  type ThemePreference,
} from '@/features/settings/theme-preference';
import { ProfileDetailsSheet } from '@/features/profile/details-sheet';
import { runningUpdate } from '@/features/settings/updates';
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
  const details = useRef<BottomSheetModal>(null);
  const noteBug = useNoteBug();
  const [preference, setPreference] = useState<ThemePreference>(getThemePreference);
  const today = useToday(session?.user.id);

  const settings = parseSettings(profile?.settings);
  const name = profile?.display_name?.trim() || strings.tabs.profile;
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={strings.profile.openDetails}
        onPress={() => details.current?.present()}
        className="flex-row items-center gap-3.5 rounded-lg bg-surface p-4 active:opacity-80"
      >
        <View className="h-16 w-16 items-center justify-center rounded-full bg-surface-muted">
          <Mark size={30} bars={colors.text} stroke={colors.accent} />
        </View>
        <View className="min-w-0 flex-1 gap-0.5">
          <Headline numberOfLines={1}>{name}</Headline>
          <Caption numberOfLines={1}>{strings.profile.openDetails}</Caption>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
      </Pressable>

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
          <List.Section.Title>{strings.settings.section}</List.Section.Title>
          <List.Section.Content>
            <List.Item onPress={() => router.push('/settings')}>
              <List.Item.Icon>
                <RowIcon name="tune" />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.settings.title}</List.Item.Title>
                <List.Item.Subtitle numberOfLines={2}>{strings.settings.open}</List.Item.Subtitle>
              </List.Item.Content>
              <List.Item.Chevron />
            </List.Item>
          </List.Section.Content>
        </List.Section>

        <List.Section>
          <List.Section.Title>{strings.bugs.section}</List.Section.Title>
          <List.Section.Content>
            <List.Item onPress={() => noteBug?.()}>
              <List.Item.Icon>
                <RowIcon name="bug-outline" />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.bugs.note}</List.Item.Title>
                <List.Item.Subtitle numberOfLines={2}>{strings.bugs.noteHint}</List.Item.Subtitle>
              </List.Item.Content>
              <List.Item.Chevron />
            </List.Item>
            <List.Separator />
            <List.Item onPress={() => router.push('/bugs')}>
              <List.Item.Icon>
                <RowIcon name="format-list-checks" />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.bugs.list}</List.Item.Title>
                <List.Item.Subtitle numberOfLines={2}>{strings.bugs.listHint}</List.Item.Subtitle>
              </List.Item.Content>
              <List.Item.Chevron />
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

      <ProfileDetailsSheet ref={details} />

      <Caption className="pt-1 text-center">
        {[strings.app.name, Constants.expoConfig?.version, runningUpdate()]
          .filter(Boolean)
          .join(' ')}
      </Caption>
    </Screen>
  );
}
