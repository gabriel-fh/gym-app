import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Updates from 'expo-updates';

import type { BugNote } from './model';

/**
 * The build and the phone a note was taken on, read from what the binary reports.
 * A value the binary does not carry stays null rather than being guessed.
 */
export function buildInfo(): Pick<
  BugNote,
  'appVersion' | 'runtimeVersion' | 'updateId' | 'channel' | 'device'
> {
  const model = Device.modelName;
  const os = Device.osVersion;

  return {
    appVersion: Constants.expoConfig?.version ?? null,
    runtimeVersion: Updates.runtimeVersion ?? null,
    updateId: Updates.updateId ?? null,
    channel: Updates.channel ?? null,
    device: model ? `${model}${os ? ` Android ${os}` : ''}` : null,
  };
}
