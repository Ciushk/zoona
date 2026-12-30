import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ro.zoona.app',
  appName: 'Zoona.ro',
  webDir: 'www',
  server: {
    url: 'https://zoona.ro',
    cleartext: false,
    errorPath: 'offline.html',
    allowNavigation: [
      'zoona.ro',
      '*.zoona.ro',
      '*.firebaseapp.com',
      '*.googleapis.com',
      '*.facebook.com',
      'api.login.yahoo.com',
    ],
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    adjustMarginsForEdgeToEdge: 'disable',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#1668F3',
      showSpinner: false,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    StatusBar: {
      overlaysWebView: false,
      style: 'DEFAULT',
      backgroundColor: '#FFFFFF',
    },
    // Native Yahoo sign-in (build 1.0.20+). skipNativeAuth stays false so the
    // Firebase Android SDK signs in and exposes a native Firebase ID token,
    // which the WebView exchanges for a custom token via /api/auth/native-exchange.
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ['yahoo.com'],
    },
  },
};

export default config;
