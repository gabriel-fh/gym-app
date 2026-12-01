import { useSyncExternalStore } from 'react';

import { currentWrites, onWritesChange, type Writes } from './sync-queue';

/** What the phone wrote and a saved read may not hold, kept current as the queue moves. */
export function useWrites(): Writes {
  return useSyncExternalStore(onWritesChange, currentWrites);
}
