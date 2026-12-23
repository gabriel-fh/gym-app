import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, View } from 'react-native';

import { Back } from '@/components/ui/back';
import { List } from '@/components/ui/reacticx/primitives/list';
import { Switch } from '@/components/ui/reacticx/primitives/switch';
import { Screen } from '@/components/ui/screen';
import { Segments } from '@/components/ui/segments';
import { Body, Caption, Headline } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { exportData, shareExport } from '@/features/settings/export';
import { saveSettings } from '@/features/settings/persist';
import { parseSettings, type UserSettings } from '@/features/settings/settings';
import { Stepper } from '@/features/settings/stepper';
import { applyUpdate, checkForUpdate } from '@/features/settings/updates';
import { useSessionStore } from '@/features/session/store';
import {
  getNotificationPermission,
  hasExactAlarmPermission,
  requestExactAlarmPermission,
  requestNotificationPermission,
} from '@/lib/notifications';
import { strings } from '@/strings';
import { useScheme, useThemeColors } from '@/theme';

const MINUTE_STEP = 15;

const SOUNDS = [
  { value: 'twoBeeps', label: strings.settings.restSoundTwoBeeps },
  { value: 'soft', label: strings.settings.restSoundSoft },
] as const satisfies readonly { value: UserSettings['restSound']; label: string }[];

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}

/** The whole line is the switch: a wide target, and one thing to a screen reader. */
function SwitchRow({
  title,
  hint,
  checked,
  onChange,
}: {
  title: string;
  hint: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  const scheme = useScheme();

  return (
    <List.Item
      accessibilityRole="switch"
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
    >
      <List.Item.Content>
        <List.Item.Title>{title}</List.Item.Title>
        <List.Item.Subtitle>{hint}</List.Item.Subtitle>
      </List.Item.Content>
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
        <Switch size="sm" checked={checked} theme={scheme} />
      </View>
    </List.Item>
  );
}

/** A permission already given is settled, so it goes quiet; one missing is a line to tap. */
function PermissionRow({
  granted,
  on,
  off,
  ask,
  onAsk,
}: {
  granted: boolean;
  on: string;
  off: string;
  ask: string;
  onAsk: () => void;
}) {
  const colors = useThemeColors();

  return (
    <List.Item onPress={granted ? undefined : onAsk}>
      <List.Item.Content>
        <List.Item.Title style={granted ? { color: colors.textMuted } : undefined}>
          {granted ? on : off}
        </List.Item.Title>
        {granted ? null : <List.Item.Subtitle>{ask}</List.Item.Subtitle>}
      </List.Item.Content>
      {granted ? (
        <MaterialCommunityIcons name="check" size={20} color={colors.textMuted} />
      ) : (
        <List.Item.Chevron />
      )}
    </List.Item>
  );
}

/** The quiet window, set in whole hours: minutes of silence are nobody's decision. */
function QuietRow({
  label,
  hour,
  onChange,
}: {
  label: string;
  hour: number;
  onChange: (next: number) => void;
}) {
  return (
    <View className="mt-2 flex-row items-center justify-between gap-4">
      <Body className="flex-1">{label}</Body>
      <Stepper
        value={`${pad(hour)}:00`}
        lessLabel={`${label}: ${strings.settings.hourLess}`}
        moreLabel={`${label}: ${strings.settings.hourMore}`}
        onLess={() => onChange((hour + 23) % 24)}
        onMore={() => onChange((hour + 1) % 24)}
      />
    </View>
  );
}

/** What the row does when tapped, or that it is doing it. */
function RowAction({ name, busy }: { name: 'export' | 'refresh'; busy: boolean }) {
  const colors = useThemeColors();

  return (
    <View className="h-5 w-5 items-center justify-center">
      {busy ? (
        <ActivityIndicator size="small" color={colors.textMuted} />
      ) : (
        <MaterialCommunityIcons name={name} size={20} color={colors.textMuted} />
      )}
    </View>
  );
}

export default function SettingsScreen() {
  const { session, profile, refreshProfile } = useSession();
  const scheme = useScheme();

  const [settings, setSettings] = useState<UserSettings>(() => parseSettings(profile?.settings));
  const [notifications, setNotifications] = useState(false);
  const [exact, setExact] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const [updateLine, setUpdateLine] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    void getNotificationPermission().then(setNotifications);
    void hasExactAlarmPermission().then(setExact);
  }, []);

  const change = async (next: Partial<UserSettings>) => {
    if (!session) {
      return;
    }

    const optimistic = parseSettings({ ...settings, ...next });
    setSettings(optimistic);
    setSaveFailed(false);

    try {
      await saveSettings(session.user.id, settings, next);
      await refreshProfile();
    } catch {
      setSettings(parseSettings(profile?.settings));
      setSaveFailed(true);
    }
  };

  const exportAll = async () => {
    setExporting(true);
    setExported(0);

    try {
      const result = await exportData(setExported);
      await shareExport(result);
      Alert.alert(
        strings.settings.export,
        strings.settings.exportDone.replace('%s', String(result.rows)),
      );
    } catch {
      Alert.alert(strings.settings.export, strings.settings.exportFailed);
    } finally {
      setExporting(false);
      setExported(null);
    }
  };

  const update = async () => {
    setChecking(true);
    const outcome = await checkForUpdate();
    setChecking(false);

    if (outcome === 'ready') {
      Alert.alert(strings.settings.update, strings.settings.updateReady, [
        { text: strings.phase.cancel, style: 'cancel' },
        { text: strings.settings.updateApply, onPress: () => void applyUpdate() },
      ]);
      return;
    }

    setUpdateLine(
      outcome === 'none'
        ? strings.settings.updateNone
        : outcome === 'unsupported'
          ? strings.settings.updateUnsupported
          : strings.settings.updateError,
    );
  };

  const hour = settings.reminderHour;
  const minute = settings.reminderMinute;

  return (
    <Screen title={strings.settings.title} above={<Back />}>
      {saveFailed ? (
        <Caption accessibilityLiveRegion="polite" className="text-danger">
          {strings.settings.saveFailed}
        </Caption>
      ) : null}

      <List theme={scheme}>
        <List.Section>
          <List.Section.Title>{strings.settings.reminder}</List.Section.Title>
          <List.Section.Content>
            <SwitchRow
              title={strings.settings.reminderOn}
              hint={strings.settings.reminderHint}
              checked={settings.reminderEnabled}
              onChange={(checked) => void change({ reminderEnabled: checked })}
            />

            {settings.reminderEnabled ? (
              <View className="gap-2.5 px-4 pb-4 pt-3.5">
                <Body>{strings.settings.reminderTime}</Body>
                <View className="flex-row items-center gap-2">
                  <Stepper
                    size="lg"
                    value={pad(hour)}
                    lessLabel={`${strings.settings.reminderTime}: ${strings.settings.hourLess}`}
                    moreLabel={`${strings.settings.reminderTime}: ${strings.settings.hourMore}`}
                    onLess={() => void change({ reminderHour: (hour + 23) % 24 })}
                    onMore={() => void change({ reminderHour: (hour + 1) % 24 })}
                  />
                  <Headline importantForAccessibility="no" className="text-text-muted">
                    :
                  </Headline>
                  <Stepper
                    size="lg"
                    value={pad(minute)}
                    lessLabel={`${strings.settings.reminderTime}: ${strings.settings.minuteLess}`}
                    moreLabel={`${strings.settings.reminderTime}: ${strings.settings.minuteMore}`}
                    onLess={() => void change({ reminderMinute: (minute + 60 - MINUTE_STEP) % 60 })}
                    onMore={() => void change({ reminderMinute: (minute + MINUTE_STEP) % 60 })}
                  />
                </View>
              </View>
            ) : null}
            {settings.reminderEnabled ? <List.Separator /> : null}

            <View className="px-4 pb-4 pt-3.5">
              <Body>{strings.settings.quiet}</Body>
              <Caption>{strings.settings.quietHint}</Caption>
              <QuietRow
                label={strings.settings.quietFrom}
                hour={settings.quietFromHour}
                onChange={(next) => void change({ quietFromHour: next })}
              />
              <QuietRow
                label={strings.settings.quietTo}
                hour={settings.quietToHour}
                onChange={(next) => void change({ quietToHour: next })}
              />
            </View>
          </List.Section.Content>
        </List.Section>

        <List.Section>
          <List.Section.Title>{strings.settings.restSound}</List.Section.Title>
          <Segments
            options={SOUNDS}
            selected={settings.restSound}
            onSelect={(sound) => {
              void change({ restSound: sound });
              // A workout already open books its next alarm on the sound just chosen.
              void useSessionStore.getState().setSound(sound);
            }}
          />
        </List.Section>

        <List.Section>
          <List.Section.Title>{strings.settings.rest}</List.Section.Title>
          <List.Section.Content>
            <SwitchRow
              title={strings.settings.restAuto}
              hint={strings.settings.restAutoHint}
              checked={settings.restAutoStart}
              onChange={(checked) => void change({ restAutoStart: checked })}
            />
            <SwitchRow
              title={strings.settings.showRir}
              hint={strings.settings.showRirHint}
              checked={settings.showRir}
              onChange={(checked) => void change({ showRir: checked })}
            />
          </List.Section.Content>
        </List.Section>

        <List.Section>
          <List.Section.Title>{strings.settings.permissions}</List.Section.Title>
          <List.Section.Content>
            <PermissionRow
              granted={notifications}
              on={strings.settings.notificationsOn}
              off={strings.settings.notificationsOff}
              ask={strings.settings.notificationsAsk}
              onAsk={async () => setNotifications(await requestNotificationPermission())}
            />
            <PermissionRow
              granted={exact}
              on={strings.settings.exactOn}
              off={strings.settings.exactOff}
              ask={strings.settings.exactAsk}
              onAsk={async () => setExact(await requestExactAlarmPermission())}
            />
            <List.Item
              onPress={() => {
                if (Platform.OS === 'android') {
                  void Linking.sendIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS');
                  return;
                }

                void Linking.openSettings();
              }}
            >
              <List.Item.Content>
                <List.Item.Title>{strings.settings.batteryOpen}</List.Item.Title>
                <List.Item.Subtitle>{strings.settings.batteryHint}</List.Item.Subtitle>
              </List.Item.Content>
              <List.Item.Chevron />
            </List.Item>
          </List.Section.Content>
        </List.Section>

        <List.Section>
          <List.Section.Title>{strings.settings.data}</List.Section.Title>
          <List.Section.Content>
            <List.Item busy={exporting} onPress={exportAll}>
              <List.Item.Content>
                <List.Item.Title>{strings.settings.export}</List.Item.Title>
                <List.Item.Subtitle>
                  {exported === null
                    ? strings.settings.exportHint
                    : strings.settings.exportReading.replace('%s', String(exported))}
                </List.Item.Subtitle>
              </List.Item.Content>
              <RowAction name="export" busy={exporting} />
            </List.Item>
            <List.Item busy={checking} onPress={update}>
              <List.Item.Content>
                <List.Item.Title>
                  {checking ? strings.settings.updateChecking : strings.settings.updateCheck}
                </List.Item.Title>
                {updateLine ? <List.Item.Subtitle live>{updateLine}</List.Item.Subtitle> : null}
              </List.Item.Content>
              <RowAction name="refresh" busy={checking} />
            </List.Item>
          </List.Section.Content>
        </List.Section>
      </List>
    </Screen>
  );
}
