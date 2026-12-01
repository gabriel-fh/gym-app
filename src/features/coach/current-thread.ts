import { randomUUID } from 'expo-crypto';
import { useSyncExternalStore } from 'react';

/**
 * The conversation the coach screen shows. Each time the app opens it is a new one,
 * which exists only once its first question is sent; moving between tabs keeps it.
 */
let current: string | null = null;
const listeners = new Set<() => void>();
// Ids made here, for conversations the server does not have yet. Only a send to one of
// these may create it; any other id the server does not know was deleted.
const fresh = new Set<string>();

function make(): string {
  const id = randomUUID();
  fresh.add(id);
  return id;
}

function read(): string {
  current ??= make();
  return current;
}

/** The conversation open right now, read outside render (a callback that ends later). */
export function currentThread(): string {
  return read();
}

/** Whether this conversation was started on this phone, so its first send may make it. */
export function isNewThread(threadId: string): boolean {
  return fresh.has(threadId);
}

/** Made on the server, or deleted there: no later send may create it again. */
export function confirmThread(threadId: string) {
  fresh.delete(threadId);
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
  openThread(make());
}

export function useCurrentThread(): string {
  return useSyncExternalStore(subscribe, read);
}
