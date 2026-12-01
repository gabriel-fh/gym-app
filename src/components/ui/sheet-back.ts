import { BackHandler, type NativeEventSubscription } from 'react-native';

/**
 * The sheets on screen, oldest first. Android's back goes to the newest one: a sheet over
 * a screen is the thing the user is looking at, and leaving the screen under it would
 * strand whatever the sheet was holding.
 */
type Entry = { id: number; dismiss: () => void };

const open: Entry[] = [];
let subscription: NativeEventSubscription | null = null;
let nextId = 1;

function onBack(): boolean {
  const top = open[open.length - 1];

  if (!top) {
    return false;
  }

  top.dismiss();
  return true;
}

function sync() {
  // Subscribed only while a sheet is open, and always after the navigator's own handler,
  // so it is asked first and lets the event through once nothing is left to close.
  if (open.length > 0 && !subscription) {
    subscription = BackHandler.addEventListener('hardwareBackPress', onBack);
  } else if (open.length === 0 && subscription) {
    subscription.remove();
    subscription = null;
  }
}

export function sheetId(): number {
  return nextId++;
}

export function markOpen(id: number, dismiss: () => void) {
  const at = open.findIndex((entry) => entry.id === id);

  if (at >= 0) {
    open[at] = { id, dismiss };
  } else {
    open.push({ id, dismiss });
  }

  sync();
}

export function markClosed(id: number) {
  const at = open.findIndex((entry) => entry.id === id);

  if (at >= 0) {
    open.splice(at, 1);
  }

  sync();
}

/** For tests: what Android's back would do now. */
export function pressBack(): boolean {
  return onBack();
}
