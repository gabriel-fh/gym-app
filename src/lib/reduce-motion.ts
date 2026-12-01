import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

let current: boolean | null = null;
const listeners = new Set<() => void>();
let watching = false;

function set(value: boolean) {
  if (current !== value) {
    current = value;
    listeners.forEach((listener) => listener());
  }
}

function read() {
  AccessibilityInfo.isReduceMotionEnabled()
    .then(set)
    .catch(() => undefined);
}

function watch() {
  if (watching) {
    return;
  }
  watching = true;
  read();
  AccessibilityInfo.addEventListener('reduceMotionChanged', set);
  // Turned on in the system settings while the app was behind: read again on return.
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      read();
    }
  });
}

function subscribe(listener: () => void) {
  watch();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Whether the system asks for less motion, kept current while the app runs. Reanimated's
 * own answer is read once at start, so it only stands in until the system has answered.
 */
export function useReduceMotion(): boolean {
  const atStart = useReducedMotion();
  const live = useSyncExternalStore(subscribe, () => current);
  return live ?? atStart;
}
