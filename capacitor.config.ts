import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mix.browser',
  appName: 'MIX Browser',
  webDir: '.',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
    cleartext: false,
    hostname: 'mix-browser.local',
    allowNavigation: [
      'http://127.0.0.1:3456/*',
      'https://127.0.0.1:3457/*',
      'https://mix-search.local/*',
      'https://*.torproject.org/*',
      'https://check.torproject.org/*',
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
    overrideUserAgent: 'MIX Browser/1.2.2 (Mobile; Android)',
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
    overrideUserAgent: 'MIX Browser/1.2.2 (Mobile; iOS)',
    plist: {
      NSPhotoLibraryAddUsageDescription: 'MIX Browser needs access to your photo library',
      NSCameraUsageDescription: 'MIX Browser needs access to your camera',
      NSMicrophoneUsageDescription: 'MIX Browser needs access to your microphone',
      NSLocationWhenInUseUsageDescription: 'MIX Browser needs access to your location',
    },
  },
};

export default config;
