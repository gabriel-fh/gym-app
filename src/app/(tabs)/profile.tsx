import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, View } from 'react-native';

import type { BottomSheetModal } from '@gorhom/bottom-sheet';

import { Mark } from '@/components/brand/mark';
import { List } from '@/components/ui/reacticx/primitives/list';
import { Screen } from '@/components/ui/screen';
import { Segments } from '@/components/ui/segments';
import { TextAction } from '@/components/ui/text-action';
import { Caption, Headline } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { useNoteBug } from '@/features/bugs/use-note-bug';
import { ProfileDetailsSheet } from '@/features/profile/details-sheet';
import { parseSettings } from '@/features/settings/settings';
import {
  getThemePreference,
  setThemePreference,
  type ThemePreference,
} from '@/features/settings/theme-preference';
import { runningUpdate } from '@/features/settings/updates';
import { scheduleTestAlarm } from '@/lib/notifications';
import { strings } from '@/strings';
import { useScheme, useThemeColors } from '@/theme';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

const THEMES = [
  { value: 'system', label: strings.profile.followSystem },
  { value: 'light', label: strings.onboarding.themeLight },
  { value: 'dark', label: strings.onboarding.themeDark },
] as const satisfies readonly { value: ThemePreference; label: string }[];

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}

function RowIcon({ name }: { name: IconName }) {
  const colors = useThemeColors();
  return <MaterialCommunityIcons name={name} size={22} color={colors.textMuted} />;
}

export default function ProfileScreen() {
  const { profile, signOut } = useSession();
  const scheme = useScheme();
  const colors = useThemeColors();
  const [tested, setTested] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  const details = useRef<BottomSheetModal>(null);
  const noteBug = useNoteBug();
  const [preference, setPreference] = useState<ThemePreference>(getThemePreference);

  const settings = parseSettings(profile?.settings);
  const name = profile?.display_name?.trim() || strings.tabs.profile;
  const reminder = `${pad(settings.reminderHour)}:${pad(settings.reminderMinute)}`;

  const applyTheme = (next: ThemePreference) => {
    setPreference(next);
    setThemePreference(next);
  };

  const leave = async () => {
    setLeaving(true);
    setSignOutFailed(false);
    const left = await signOut();
    setLeaving(false);
    setSignOutFailed(!left);
  };

  const askToLeave = () => {
    Alert.alert(strings.auth.signOut, strings.auth.signOutConfirm, [
      { text: strings.common.cancel, style: 'cancel' },
      { text: strings.auth.signOutYes, style: 'destructive', onPress: () => void leave() },
    ]);
  };

  return (
    <Screen title={strings.tabs.profile}>
      <List theme={scheme}>
        <List.Section>
          <List.Section.Content>
            <List.Item onPress={() => details.current?.present()}>
              <List.Item.Icon>
                <Mark width={28} bars={colors.text} stroke={colors.accent} />
              </List.Item.Icon>
              <View className="min-w-0 flex-1 py-3.5">
                <Headline>{name}</Headline>
                <Caption>{strings.profile.openDetails}</Caption>
              </View>
              <List.Item.Chevron />
            </List.Item>
            <List.Item onPress={() => router.push('/settings')}>
              <List.Item.Icon>
                <RowIcon name="tune" />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.settings.title}</List.Item.Title>
                <List.Item.Subtitle>{strings.settings.open}</List.Item.Subtitle>
              </List.Item.Content>
              <List.Item.Chevron />
            </List.Item>
            <List.Item onPress={() => router.push('/change-password')}>
              <List.Item.Icon>
                <RowIcon name="lock-outline" />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.auth.changePassword}</List.Item.Title>
                <List.Item.Subtitle>{strings.auth.changePasswordHint}</List.Item.Subtitle>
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
                <List.Item.Subtitle>{strings.bugs.noteHint}</List.Item.Subtitle>
              </List.Item.Content>
              <List.Item.Chevron />
            </List.Item>
            <List.Item onPress={() => router.push('/bugs')}>
              <List.Item.Icon>
                <RowIcon name="format-list-checks" />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.bugs.list}</List.Item.Title>
                <List.Item.Subtitle>{strings.bugs.listHint}</List.Item.Subtitle>
              </List.Item.Content>
              <List.Item.Chevron />
            </List.Item>
          </List.Section.Content>
        </List.Section>

        <List.Section>
          <List.Section.Title>{strings.profile.alarm}</List.Section.Title>
          <List.Section.Content>
            {/* The time is set in Ajustes, beside the alarm it rings. */}
            <List.Item onPress={() => router.push('/settings')}>
              <List.Item.Icon>
                <RowIcon name="bell-outline" />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.onboarding.reminderTime}</List.Item.Title>
              </List.Item.Content>
              <List.Item.Value>{reminder}</List.Item.Value>
              <List.Item.Chevron />
            </List.Item>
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
                <List.Item.Subtitle live>
                  {tested ? strings.onboarding.testAlarmScheduled : strings.profile.testAlarmHint}
                </List.Item.Subtitle>
              </List.Item.Content>
              {/* It rings right here instead of opening a page, so it is not a chevron. */}
              <MaterialCommunityIcons name="play" size={20} color={colors.textMuted} />
            </List.Item>
          </List.Section.Content>
        </List.Section>

        <List.Section>
          <List.Section.Title>{strings.profile.appearance}</List.Section.Title>
          <Segments options={THEMES} selected={preference} onSelect={applyTheme} />
          <Caption>{strings.profile.followSystemHint}</Caption>
        </List.Section>
      </List>

      {/* The last line of the page, held off the tab bar so a tap meant for a tab misses it. */}
      <View className="-mt-2 gap-1 pb-6">
        <View className="flex-row items-center justify-between gap-4">
          <TextAction
            label={strings.auth.signOut}
            tone="danger"
            disabled={leaving}
            onPress={askToLeave}
          />
          <Caption className="shrink text-right" style={{ fontVariant: ['tabular-nums'] }}>
            {[strings.app.name, Constants.expoConfig?.version, runningUpdate()]
              .filter(Boolean)
              .join(' ')}
          </Caption>
        </View>

        {signOutFailed ? (
          <Caption accessibilityLiveRegion="polite" className="text-danger">
            {strings.auth.signOutFailed}
          </Caption>
        ) : null}
      </View>

      <ProfileDetailsSheet ref={details} />
    </Screen>
  );
}
