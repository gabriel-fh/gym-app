import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState } from 'react';
import { Alert, Linking, Platform, View } from 'react-native';

import { Back } from '@/components/ui/back';
import { Button } from '@/components/ui/button';
import { Choice } from '@/components/ui/choice';
import { List } from '@/components/ui/reacticx/primitives/list';
import { Switch } from '@/components/ui/reacticx/primitives/switch';
import { Screen } from '@/components/ui/screen';
import { Caption, Label } from '@/components/ui/typography';
import { TimeStepper } from '@/components/ui/time-stepper';
import { useSession } from '@/features/auth/session-provider';
import { exportData, shareExport } from '@/features/settings/export';
import { saveSettings } from '@/features/settings/persist';
import { useSessionStore } from '@/features/session/store';
import { parseSettings, type UserSettings } from '@/features/settings/settings';
import { applyUpdate, checkForUpdate } from '@/features/settings/updates';
import {
  getNotificationPermission,
  hasExactAlarmPermission,
  requestExactAlarmPermission,
  requestNotificationPermission,
} from '@/lib/notifications';
import { strings } from '@/strings';
import { useScheme, useThemeColors } from '@/theme';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

function RowIcon({ name }: { name: IconName }) {
  const colors = useThemeColors();
  return <MaterialCommunityIcons name={name} size={19} color={colors.textMuted} />;
}

function pad(value: number): string {
  return value.toString().padStart(2, '0');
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
    <View className="flex-row items-center justify-between gap-4 py-2">
      <Caption className="flex-1">{label}</Caption>

      <View className="flex-row items-center gap-3">
        <Button
          label="-"
          variant="secondary"
          size="md"
          fullWidth={false}
          onPress={() => onChange((hour + 23) % 24)}
        />
        <Caption className="w-12 text-center text-text" style={{ fontVariant: ['tabular-nums'] }}>
          {`${pad(hour)}:00`}
        </Caption>
        <Button
          label="+"
          variant="secondary"
          size="md"
          fullWidth={false}
          onPress={() => onChange((hour + 1) % 24)}
        />
      </View>
    </View>
  );
}

export default function SettingsScreen() {
  const { session, profile, refreshProfile } = useSession();
  const scheme = useScheme();
  const colors = useThemeColors();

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
      await shareExport(result.path);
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

  return (
    <Screen title={strings.settings.title} above={<Back />}>
      {saveFailed ? <Caption className="text-danger">{strings.settings.saveFailed}</Caption> : null}

      <List theme={scheme}>
        <List.Section>
          <List.Section.Title>{strings.settings.reminder}</List.Section.Title>
          <List.Section.Content>
            <List.Item>
              <List.Item.Icon>
                <RowIcon name="bell-outline" />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.settings.reminderOn}</List.Item.Title>
                <List.Item.Subtitle numberOfLines={2}>
                  {strings.settings.reminderHint}
                </List.Item.Subtitle>
              </List.Item.Content>
              <Switch
                size="sm"
                checked={settings.reminderEnabled}
                onCheckedChange={(checked) => void change({ reminderEnabled: checked })}
                theme={scheme}
                trackColor={colors.accentFill}
              />
            </List.Item>
          </List.Section.Content>
        </List.Section>
      </List>

      {settings.reminderEnabled ? (
        <View className="gap-3 rounded-lg bg-surface p-4">
          <Label>{strings.settings.reminderTime}</Label>
          <TimeStepper
            hour={settings.reminderHour}
            minute={settings.reminderMinute}
            label={strings.settings.reminderTime}
            onChange={(next) =>
              void change({ reminderHour: next.hour, reminderMinute: next.minute })
            }
          />
        </View>
      ) : null}

      <View className="gap-1 rounded-lg bg-surface p-4">
        <Label>{strings.settings.quiet}</Label>
        <Caption>{strings.settings.quietHint}</Caption>

        <QuietRow
          label={strings.settings.quietFrom}
          hour={settings.quietFromHour}
          onChange={(hour) => void change({ quietFromHour: hour })}
        />
        <QuietRow
          label={strings.settings.quietTo}
          hour={settings.quietToHour}
          onChange={(hour) => void change({ quietToHour: hour })}
        />
      </View>

      <View className="gap-3 rounded-lg bg-surface p-4">
        <Label>{strings.settings.restSound}</Label>
        <Choice
          size="chip"
          label={strings.settings.restSound}
          options={[
            { value: 'twoBeeps', label: strings.settings.restSoundTwoBeeps },
            { value: 'soft', label: strings.settings.restSoundSoft },
          ]}
          selected={[settings.restSound]}
          onToggle={(value) => {
            const sound = value as UserSettings['restSound'];
            void change({ restSound: sound });
            // A workout already open books its next alarm on the sound just chosen.
            void useSessionStore.getState().setSound(sound);
          }}
        />
      </View>

      <List theme={scheme}>
        <List.Section>
          <List.Section.Title>{strings.settings.rest}</List.Section.Title>
          <List.Section.Content>
            <List.Item>
              <List.Item.Icon>
                <RowIcon name="timer-outline" />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.settings.restAuto}</List.Item.Title>
                <List.Item.Subtitle>{strings.settings.restAutoHint}</List.Item.Subtitle>
              </List.Item.Content>
              <Switch
                size="sm"
                checked={settings.restAutoStart}
                onCheckedChange={(checked) => void change({ restAutoStart: checked })}
                theme={scheme}
                trackColor={colors.accentFill}
              />
            </List.Item>
            <List.Separator />
            <List.Item>
              <List.Item.Icon>
                <RowIcon name="numeric" />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>{strings.settings.showRir}</List.Item.Title>
                <List.Item.Subtitle numberOfLines={2}>
                  {strings.settings.showRirHint}
                </List.Item.Subtitle>
              </List.Item.Content>
              <Switch
                size="sm"
                checked={settings.showRir}
                onCheckedChange={(checked) => void change({ showRir: checked })}
                theme={scheme}
                trackColor={colors.accentFill}
              />
            </List.Item>
          </List.Section.Content>
        </List.Section>

        <List.Section>
          <List.Section.Title>{strings.settings.permissions}</List.Section.Title>
          <List.Section.Content>
            <List.Item
              onPress={
                notifications
                  ? undefined
                  : async () => setNotifications(await requestNotificationPermission())
              }
            >
              <List.Item.Icon>
                <RowIcon name={notifications ? 'bell-check-outline' : 'bell-off-outline'} />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>
                  {notifications
                    ? strings.settings.notificationsOn
                    : strings.settings.notificationsOff}
                </List.Item.Title>
                {notifications ? null : (
                  <List.Item.Subtitle>{strings.settings.notificationsAsk}</List.Item.Subtitle>
                )}
              </List.Item.Content>
            </List.Item>
            <List.Separator />
            <List.Item
              onPress={
                exact ? undefined : async () => setExact(await requestExactAlarmPermission())
              }
            >
              <List.Item.Icon>
                <RowIcon name={exact ? 'alarm-check' : 'alarm-off'} />
              </List.Item.Icon>
              <List.Item.Content>
                <List.Item.Title>
                  {exact ? strings.settings.exactOn : strings.settings.exactOff}
                </List.Item.Title>
                {exact ? null : (
                  <List.Item.Subtitle>{strings.settings.exactAsk}</List.Item.Subtitle>
                )}
              </List.Item.Content>
            </List.Item>
          </List.Section.Content>
        </List.Section>
      </List>

      <View className="gap-3 rounded-lg bg-surface p-4">
        <View className="gap-0.5">
          <Label>{strings.settings.battery}</Label>
          <Caption>{strings.settings.batteryHint}</Caption>
        </View>

        <Button
          label={strings.settings.batteryOpen}
          variant="secondary"
          size="md"
          onPress={() => {
            if (Platform.OS === 'android') {
              void Linking.sendIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS');
              return;
            }

            void Linking.openSettings();
          }}
        />
      </View>

      <View className="gap-3 rounded-lg bg-surface p-4">
        <View className="gap-0.5">
          <Label>{strings.settings.data}</Label>
          <Caption>
            {exported === null
              ? strings.settings.exportHint
              : strings.settings.exportReading.replace('%s', String(exported))}
          </Caption>
        </View>

        <Button
          label={strings.settings.export}
          variant="secondary"
          size="md"
          onPress={exportAll}
          loading={exporting}
        />
      </View>

      <View className="gap-3 rounded-lg bg-surface p-4">
        <View className="gap-0.5">
          <Label>{strings.settings.update}</Label>
          {updateLine ? <Caption>{updateLine}</Caption> : null}
        </View>

        <Button
          label={checking ? strings.settings.updateChecking : strings.settings.updateCheck}
          variant="secondary"
          size="md"
          onPress={update}
          loading={checking}
        />
      </View>
    </Screen>
  );
}
