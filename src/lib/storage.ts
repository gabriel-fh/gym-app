/**
 * Local storage. Two MMKV instances: one plain, for anything that is merely cached
 * or a preference, and one encrypted, for the Supabase session. The encryption key
 * lives in expo-secure-store, which is backed by the Android keystore.
 *
 * Everything read back is parsed with zod, because a value written by an older
 * build is as untrusted as anything else crossing a boundary.
 */
import { getRandomBytes } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { createMMKV, type MMKV } from 'react-native-mmkv';
import { z } from 'zod';

const ENCRYPTION_KEY_NAME = 'mmkv-encryption-key';

/** AES-256 takes at most 32 bytes, so 16 random bytes in hex fit exactly. */
const ENCRYPTION_KEY_BYTES = 16;

/** Bump when a stored shape changes in a way an old value cannot satisfy. */
export const STORAGE_SCHEMA_VERSION = 1;

const SCHEMA_VERSION_KEY = 'storage.schemaVersion';

function readOrCreateEncryptionKey(): string {
  const existing = SecureStore.getItem(ENCRYPTION_KEY_NAME);
  if (existing) {
    return existing;
  }

  const bytes = getRandomBytes(ENCRYPTION_KEY_BYTES);
  const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

  SecureStore.setItem(ENCRYPTION_KEY_NAME, key, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
  });

  return key;
}

export const appStorage = createMMKV({ id: 'gym-app' });

export const secureStorage = createMMKV({
  id: 'gym-app-secure',
  encryptionKey: readOrCreateEncryptionKey(),
  encryptionType: 'AES-256',
});

/**
 * Not cache: work that has not reached the server yet. Each one validates itself on
 * read and drops only what no longer fits, so a new build never needs to wipe it.
 */
const DURABLE_KEYS = ['sync.queue', 'session.draft', 'bugs.queue'];

/** Kept per account, so each is a key of its own under the prefix. */
const DURABLE_PREFIXES = ['bugs.draft.'];

function isDurable(key: string): boolean {
  return DURABLE_KEYS.includes(key) || DURABLE_PREFIXES.some((prefix) => key.startsWith(prefix));
}

/**
 * Drops cached values written by an incompatible build. The encrypted instance is
 * left alone: losing it would sign me out for no reason.
 */
export function migrateStorage(): void {
  const stored = appStorage.getNumber(SCHEMA_VERSION_KEY);

  if (stored === STORAGE_SCHEMA_VERSION) {
    return;
  }

  if (stored !== undefined) {
    for (const key of appStorage.getAllKeys()) {
      if (!isDurable(key)) {
        appStorage.remove(key);
      }
    }
  }

  appStorage.set(SCHEMA_VERSION_KEY, STORAGE_SCHEMA_VERSION);
}

/** Reads a JSON value and validates it. A value that no longer fits is dropped. */
export function readJson<Schema extends z.ZodType>(
  storage: MMKV,
  key: string,
  schema: Schema,
): z.infer<Schema> | null {
  const raw = storage.getString(key);
  if (raw === undefined) {
    return null;
  }

  try {
    const parsed = schema.safeParse(JSON.parse(raw));
    if (parsed.success) {
      return parsed.data;
    }
  } catch {
    // A value we cannot even parse as JSON is as good as absent.
  }

  storage.remove(key);
  return null;
}

export function writeJson(storage: MMKV, key: string, value: unknown): void {
  storage.set(key, JSON.stringify(value));
}

/** The storage adapter supabase-js expects, backed by the encrypted instance. */
export const supabaseSessionStorage = {
  getItem: (key: string) => secureStorage.getString(key) ?? null,
  setItem: (key: string, value: string) => {
    secureStorage.set(key, value);
  },
  removeItem: (key: string) => {
    secureStorage.remove(key);
  },
};
