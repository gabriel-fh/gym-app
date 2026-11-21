import Constants from 'expo-constants';
import { Platform } from 'react-native';

type ErrorUtilsLike = {
  getGlobalHandler: () => (error: unknown, isFatal?: boolean) => void;
  setGlobalHandler: (handler: (error: unknown, isFatal?: boolean) => void) => void;
};

declare const ErrorUtils: ErrorUtilsLike | undefined;

export type RecordedError = {
  at: string;
  origin: string;
  message: string;
  stack?: string;
};

const MAX_RECORDED = 10;
const recorded: RecordedError[] = [];

export function toRecordedError(origin: string, error: unknown): RecordedError {
  const value = error instanceof Error ? error : new Error(String(error));
  return {
    at: new Date().toISOString(),
    origin,
    message: value.message,
    stack: value.stack,
  };
}

export function recordError(origin: string, error: unknown): RecordedError {
  const entry = toRecordedError(origin, error);
  recorded.unshift(entry);
  recorded.length = Math.min(recorded.length, MAX_RECORDED);
  return entry;
}

export function getRecordedErrors(): readonly RecordedError[] {
  return recorded;
}

/**
 * The text behind "Copiar detalhes". It carries no training data and no notes, only what
 * is needed to find the bug.
 */
export function describeError(error: unknown, origin = 'screen'): string {
  const entry = toRecordedError(origin, error);
  return [
    `App: ${Constants.expoConfig?.name ?? 'Gym App'} ${Constants.expoConfig?.version ?? ''}`.trim(),
    `Update: ${Constants.expoConfig?.runtimeVersion ?? 'desconhecida'}`,
    `Android: ${Platform.Version}`,
    `Quando: ${entry.at}`,
    `Origem: ${entry.origin}`,
    `Erro: ${entry.message}`,
    entry.stack ? `\n${entry.stack}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

let installed = false;

/**
 * Catches what no error boundary sees: errors thrown outside React and promises that
 * reject with nobody listening.
 */
export function installGlobalErrorHandlers(): void {
  if (installed) {
    return;
  }
  installed = true;

  if (typeof ErrorUtils !== 'undefined') {
    const previous = ErrorUtils.getGlobalHandler();
    ErrorUtils.setGlobalHandler((error, isFatal) => {
      recordError(isFatal ? 'fatal' : 'global', error);
      previous(error, isFatal);
    });
  }

  try {
    // React Native ships this tracker; it is the only way to see rejections on Hermes.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const tracking = require('promise/setimmediate/rejection-tracking') as {
      enable: (options: {
        allRejections: boolean;
        onUnhandled: (id: number, error: unknown) => void;
        onHandled: () => void;
      }) => void;
    };

    tracking.enable({
      allRejections: true,
      onUnhandled: (_id, error) => {
        recordError('unhandled-rejection', error);
      },
      onHandled: () => {},
    });
  } catch {
    // Older or trimmed builds may not expose the tracker. The global handler still runs.
  }
}
