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

/**
 * The update the app is running, in six characters. An app installed by APK has no store
 * page to check, so the only way to know whether an update arrived is to read it here.
 */
export function runningUpdate(): string | null {
  return Updates.updateId ? Updates.updateId.slice(0, 6) : null;
}
