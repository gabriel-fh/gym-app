import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { onlineManager, QueryClient } from '@tanstack/react-query';
import type { PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
import NetInfo from '@react-native-community/netinfo';
import { z } from 'zod';

import { appStorage, STORAGE_SCHEMA_VERSION } from './storage';

/**
 * The read side of offline. What the screens fetched is kept on the phone, so a gym
 * without signal still opens on the phase, the week and the workout of the day.
 */

/** How long a saved answer may stand in for the server. A phase runs about a month. */
export const CACHE_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 30;

/**
 * Bump when the shape of a saved query changes. An older copy is then dropped instead of
 * being read as the new shape.
 */
const CACHE_VERSION = 2;

const CACHE_KEY = 'query.cache';

/** Only what training and the menu need. Every key carries the account, so one never reads another's. */
const PERSISTED = new Set(['today', 'prescription', 'month', 'movement', 'diet', 'history']);

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Training data is read far more often than it changes.
      staleTime: 60_000,
      retry: 2,
      refetchOnWindowFocus: false,
      // A saved answer has to outlive the screen that asked for it to be saved at all.
      gcTime: CACHE_MAX_AGE_MS,
    },
  },
});

// Without this the client believes it is always online: a query fails three times in a
// row in flight mode instead of waiting, and nothing refetches when the signal returns.
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((state) => {
    setOnline(Boolean(state.isConnected) && state.isInternetReachable !== false);
  }),
);

/** The outer shape of the saved cache. What is inside each query is the screen's own type. */
const persistedSchema = z.object({
  buster: z.string(),
  timestamp: z.number(),
  clientState: z.object({
    queries: z.array(
      z
        .object({ queryKey: z.array(z.unknown()), queryHash: z.string(), state: z.unknown() })
        .passthrough(),
    ),
    mutations: z.array(z.unknown()),
  }),
});

const persister = createAsyncStoragePersister({
  key: CACHE_KEY,
  throttleTime: 1000,
  storage: {
    getItem: (key) => appStorage.getString(key) ?? null,
    setItem: (key, value) => {
      appStorage.set(key, value);
    },
    removeItem: (key) => {
      appStorage.remove(key);
    },
  },
  deserialize: (raw) => {
    const parsed = persistedSchema.safeParse(JSON.parse(raw));

    if (!parsed.success) {
      throw new Error('Saved query cache does not fit');
    }

    return parsed.data as never;
  },
});

/**
 * Drops the saved copy at once. Clearing the client alone leaves the last snapshot on
 * disk until the throttled save runs, and a process killed meanwhile keeps it.
 */
export function dropSavedCache(): void {
  appStorage.remove(CACHE_KEY);
}

export const persistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister,
  maxAge: CACHE_MAX_AGE_MS,
  buster: `${STORAGE_SCHEMA_VERSION}.${CACHE_VERSION}`,
  dehydrateOptions: {
    // A refetch that failed leaves the query in error with the last good answer still in
    // it. That answer is what has to survive, so the test is the data, not the status.
    shouldDehydrateQuery: (query) =>
      query.state.data !== undefined && PERSISTED.has(String(query.queryKey[0])),
  },
};
