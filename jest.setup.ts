import '@testing-library/react-native';

// MMKV and the keystore are native. The package ships an in-memory instance for
// exactly this, so anything that reads or writes local storage is testable.
jest.mock('react-native-mmkv', () => {
  const { createMockMMKV } = jest.requireActual(
    'react-native-mmkv/lib/createMMKV/createMockMMKV',
  );

  return { createMMKV: createMockMMKV };
});

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 'AFTER_FIRST_UNLOCK',
  getItem: () => 'test-encryption-key',
  setItem: () => undefined,
}));

jest.mock('expo-crypto', () => ({
  getRandomBytes: (count: number) => new Uint8Array(count).fill(7),
  randomUUID: () => '00000000-0000-4000-8000-000000000000',
}));
