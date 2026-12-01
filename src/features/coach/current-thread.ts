import { randomUUID } from 'expo-crypto';
import { useSyncExternalStore } from 'react';

/**
 * The conversation the coach screen shows. Each time the app opens it is a new one,
 * which exists only once its first question is sent; moving between tabs keeps it.
 */
let current: string | null = null;
const listeners = new Set<() => void>();

function read(): string {
  current ??= randomUUID();
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function openThread(threadId: string) {
  current = threadId;
  listeners.forEach((listener) => listener());
}

/** A blank conversation, made on the server with its first question. */
export function startNewThread() {
  openThread(randomUUID());
}

export function useCurrentThread(): string {
  return useSyncExternalStore(subscribe, read);
}
