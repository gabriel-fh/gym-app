import * as Updates from 'expo-updates';

export type UpdateOutcome = 'none' | 'ready' | 'error' | 'unsupported';

/**
 * The app is installed by APK and updated over the air, so this is the whole update
 * experience: ask, fetch, and let the person decide when the app restarts.
 */
export async function checkForUpdate(): Promise<UpdateOutcome> {
  if (!Updates.isEnabled) {
    return 'unsupported';
  }

  try {
    const result = await Updates.checkForUpdateAsync();

    if (!result.isAvailable) {
      return 'none';
    }

    await Updates.fetchUpdateAsync();

    return 'ready';
  } catch {
    return 'error';
  }
}

export async function applyUpdate(): Promise<void> {
  await Updates.reloadAsync();
}

/** What is running right now, for the line under the button. */
export function runningVersion(): string {
  return Updates.updateId ?? Updates.runtimeVersion ?? '';
}
