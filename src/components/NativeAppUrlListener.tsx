'use client';

import { useEffect } from 'react';
import { isNativeAndroidApp, listenNativeAppUrlOpen } from '@/lib/capacitor';

/**
 * Android App Links: when a verified https://zoona.ro link opens the app,
 * @capacitor/app fires `appUrlOpen`. Navigate the WebView to that path.
 * Native app only; does nothing on the web.
 */
export function NativeAppUrlListener() {
  useEffect(() => {
    if (!isNativeAndroidApp()) return;
    return listenNativeAppUrlOpen((rawUrl) => {
      try {
        const url = new URL(rawUrl);
        if (url.protocol !== 'https:' || url.hostname !== 'zoona.ro') return;
        const target = `${url.pathname}${url.search}${url.hash}` || '/';
        const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        if (target === current) return;
        window.location.assign(target);
      } catch {
        // Ignore malformed URLs.
      }
    });
  }, []);

  return null;
}
