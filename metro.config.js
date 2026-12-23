const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// NativeWind's own rem is 14, which left `h-11` at 38.5 px and `p-4` at 14: every measure in
// DESIGN.md is in real pixels, so a rem here is 16.
module.exports = withNativeWind(config, { input: './src/global.css', inlineRem: 16 });
