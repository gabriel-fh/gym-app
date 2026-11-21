// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    // Components copied in from the Reacticx registry. They are ours to edit, but
    // they are written in the library's own idiom: Reanimated shared values are
    // meant to be assigned to, and the registry wraps components in memo without
    // naming them. The React Compiler lint reads both as errors. Everything the
    // project writes itself stays under the full rule set.
    files: ['src/components/ui/reacticx/**', 'src/shared/**'],
    rules: {
      'react-hooks/immutability': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/exhaustive-deps': 'warn',
      'react/display-name': 'off',
      'import/first': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
    },
  },
]);
