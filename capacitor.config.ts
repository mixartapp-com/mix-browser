import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mix.browser',
  appName: 'MIX Browser',
  webDir: 'www',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
    cleartext: false,
    hostname: 'suruuk.ru',
    allowNavigation: [
      'https://suruuk.ru/*',
    ],
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: '#0f172a',
      androidSpinnerStyle: 'large',
      iosSpinnerStyle: 'large',
      spinnerColor: '#38bdf8',
    },
    // Filesystem plugin for accessing local files
    Filesystem: {
      assetsDirectoryPath: '/assets',
      persistentDirectoryPath: '/persistent',
    },
    // Camera plugin for taking photos
    Camera: {
      quality: 80,
      allowEditing: true,
      targetWidth: 640,
      targetHeight: 480,
      promptModals: {
        runoutOfMemory: true,
        saveToPhotoAlbum: true,
      },
    },
  },
  android: {
    allowMixedContent: false,
    builtInControlsEnabled: true,
    captureInputProcessing: true,
    overrideUserAgent: 'MIX Browser/1.2.124 (Mobile; Android)',
    permission: {
      'INTERNET': 'grant',
      'ACCESS_NETWORK_STATE': 'grant',
      'CAMERA': 'grant',
      'READ_EXTERNAL_STORAGE': 'grant',
      'WRITE_EXTERNAL_STORAGE': 'grant',
    },
    metadata: {
      'com.google.android.gms:ads': 'ca-app-pub-3940256099942544/6300978111',
    },
  },
  ios: {
    allowsLinkPreview: false,
    allowsBackForwardNavigationGestures: true,
    contentMode: 'mobile',
    overrideUserAgent: 'MIX Browser/1.2.124 (Mobile; iOS)',
    plist: {
      NSPhotoLibraryAddUsageDescription: 'MIX Browser needs access to your photo library',
      NSCameraUsageDescription: 'MIX Browser needs access to your camera',
      NSMicrophoneUsageDescription: 'MIX Browser needs access to your microphone',
      NSLocationWhenInUseUsageDescription: 'MIX Browser needs access to your location',
    },
  },
};

export default config;
