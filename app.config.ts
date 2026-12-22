import type { ConfigContext, ExpoConfig } from 'expo/config';

// Two installable variants, so a broken development build never costs a workout.
const isDevelopment = process.env.APP_VARIANT === 'development';

const IRON = '#101113';
const EMBER = '#D9562E';
const PAPER = '#F4F2EC';

const EAS_PROJECT_ID = 'd06b8ad8-e4e3-4ff3-bcda-4989dfc72c17';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: isDevelopment ? 'Gym App Dev' : 'Gym App',
  slug: 'gym-app',
  scheme: isDevelopment ? 'gymappdev' : 'gymapp',
  version: '1.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: isDevelopment ? './assets/brand/icon-dev.png' : './assets/brand/icon.png',
  platforms: ['android'],
  android: {
    package: isDevelopment ? 'com.gabrielfh.gymapp.dev' : 'com.gabrielfh.gymapp',
    versionCode: 2,
    adaptiveIcon: {
      foregroundImage: isDevelopment
        ? './assets/brand/adaptive-foreground-dev.png'
        : './assets/brand/adaptive-foreground.png',
      monochromeImage: './assets/brand/adaptive-monochrome.png',
      backgroundColor: isDevelopment ? EMBER : IRON,
    },
    // Training logs are health-adjacent data: keep them out of cloud backups.
    allowBackup: false,
    predictiveBackGestureEnabled: false,
    permissions: [
      'android.permission.POST_NOTIFICATIONS',
      // The app is installed by APK, never from Play, so the install-time grant applies.
      'android.permission.USE_EXACT_ALARM',
      'android.permission.SCHEDULE_EXACT_ALARM',
      'android.permission.VIBRATE',
      // Dictation in the Coach. The audio never leaves the recognizer on the phone.
      'android.permission.RECORD_AUDIO',
    ],
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-audio',
    'expo-sharing',
    [
      'expo-speech-recognition',
      {
        // Without this the manifest cannot see Google's recognizer and dictation
        // reports that no service is installed.
        androidSpeechServicePackages: ['com.google.android.googlequicksearchbox'],
      },
    ],
    [
      'expo-image-picker',
      {
        photosPermission:
          'Para trocar a foto de um exercício pela sua, o app precisa abrir as suas fotos.',
        cameraPermission: 'Para fotografar o prato e a foto do mês, o app precisa da câmera.',
      },
    ],
    [
      'expo-font',
      {
        // Embedded in the binary, so the first frame never shows a fallback face.
        fonts: [
          './node_modules/@expo-google-fonts/archivo/400Regular/Archivo_400Regular.ttf',
          './node_modules/@expo-google-fonts/archivo/500Medium/Archivo_500Medium.ttf',
          './node_modules/@expo-google-fonts/archivo/600SemiBold/Archivo_600SemiBold.ttf',
          './node_modules/@expo-google-fonts/archivo/700Bold/Archivo_700Bold.ttf',
        ],
      },
    ],
    [
      'expo-splash-screen',
      {
        image: './assets/brand/splash-light.png',
        imageWidth: 180,
        backgroundColor: PAPER,
        dark: {
          image: './assets/brand/splash-dark.png',
          backgroundColor: IRON,
        },
      },
    ],
    [
      'expo-notifications',
      {
        icon: './assets/brand/notification-icon.png',
        color: EMBER,
        sounds: ['./assets/sounds/rest_done.wav', './assets/sounds/rest_done_soft.wav'],
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  updates: {
    url: `https://u.expo.dev/${EAS_PROJECT_ID}`,
    // A build made here, outside the EAS pipeline, has to name its own channel, or the
    // update server has no branch to answer with.
    requestHeaders: {
      'expo-channel-name': isDevelopment ? 'development' : 'production',
    },
  },
  runtimeVersion: {
    policy: 'appVersion',
  },
  extra: {
    eas: {
      projectId: EAS_PROJECT_ID,
    },
  },
});
