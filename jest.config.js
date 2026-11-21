// The local-date rules only mean anything in a timezone that is not UTC, so the
// suite pins one instead of inheriting whatever the machine or the CI runner uses.
process.env.TZ = 'America/Sao_Paulo';

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  // The RLS proof runs on node:test against the real project, not here.
  roots: ['<rootDir>/src'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.d.ts'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|react-native-svg|react-native-css-interop|nativewind|@gorhom/.*|@shopify/.*|react-native-reanimated|react-native-worklets))',
  ],
};
