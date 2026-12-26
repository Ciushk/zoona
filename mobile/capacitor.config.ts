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
      'accounts.google.com',
      '*.facebook.com',
      'api.login.yahoo.com',
    ],
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    adjustMarginsForEdgeToEdge: 'force',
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
  },
};

export default config;
