'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  GA_ID,
  GOOGLE_ADS_ID,
  HAS_ANY_TRACKING,
  HAS_GOOGLE_TAG,
  HAS_META_PIXEL,
  META_PIXEL_ID,
  readCookieConsent,
  updateGoogleConsent,
} from '@/lib/analytics';
import { isNativeAndroidApp } from '@/lib/capacitor';

function ensureGtagInitialized(): void {
  if (typeof window === 'undefined' || !HAS_GOOGLE_TAG || isNativeAndroidApp()) return;

  if (!window.dataLayer) {
    window.dataLayer = [];
  }
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
    // Google Consent Mode v2 — implicit 'denied' până la acceptul utilizatorului
    window.gtag('consent', 'default', {
      ad_storage: 'denied',
      analytics_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
    window.gtag('js', new Date());
  }

  const primaryId = GA_ID || GOOGLE_ADS_ID;
  const scriptId = 'zoona-gtag-script';
  if (primaryId && !document.getElementById(scriptId)) {
    const script = document.createElement('script');
    script.id = scriptId;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(primaryId)}`;
    document.head.appendChild(script);
  }
}

function ensureMetaPixelLoaded(): void {
  if (typeof window === 'undefined' || !HAS_META_PIXEL || isNativeAndroidApp()) return;

  if (typeof window.fbq !== 'function') {
    type FbqFn = ((...args: unknown[]) => void) & {
      callMethod?: (...args: unknown[]) => void;
      queue?: unknown[];
      loaded?: boolean;
      version?: string;
      push?: (...args: unknown[]) => void;
    };
    const fbqFn: FbqFn = function fbq(...args: unknown[]) {
      if (fbqFn.callMethod) {
        fbqFn.callMethod(...args);
      } else {
        fbqFn.queue!.push(args);
      }
    };
    fbqFn.queue = [];
    fbqFn.loaded = true;
    fbqFn.version = '2.0';
    fbqFn.push = fbqFn;
    window.fbq = fbqFn;
    window._fbq = fbqFn;
  }

  const scriptId = 'zoona-meta-pixel-script';
  if (!document.getElementById(scriptId)) {
    const script = document.createElement('script');
    script.id = scriptId;
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(script);
    window.fbq('init', META_PIXEL_ID);
    window.fbq('track', 'PageView');
  }
}

export function AnalyticsScripts() {
  const pathname = usePathname();
  const googleConfiguredRef = useRef(false);
  const lastTrackedPathRef = useRef<string>('');

  useEffect(() => {
    if (!HAS_ANY_TRACKING || isNativeAndroidApp()) return;

    const applyConsent = () => {
      if (isNativeAndroidApp()) return;
      const prefs = readCookieConsent();

      if (HAS_GOOGLE_TAG) {
        ensureGtagInitialized();
        updateGoogleConsent(prefs);

        // Configurează GA4/Google Ads întotdeauna cu Consent Mode v2:
        // fără consimțământ trimite doar ping-uri cookieless (gcs=G100) pentru atribuire (ex. trafic fb / paid).
        if (!googleConfiguredRef.current) {
          if (GA_ID) {
            window.gtag?.('config', GA_ID, { anonymize_ip: true });
          }
          if (GOOGLE_ADS_ID) {
            window.gtag?.('config', GOOGLE_ADS_ID);
          }
          googleConfiguredRef.current = true;
        }
      }

      if (HAS_META_PIXEL && prefs?.marketing) {
        ensureMetaPixelLoaded();
      }
    };

    applyConsent();

    window.addEventListener('zoona:cookie-consent-updated', applyConsent);
    return () => {
      window.removeEventListener('zoona:cookie-consent-updated', applyConsent);
    };
  }, []);

  useEffect(() => {
    if (!HAS_ANY_TRACKING || !pathname || isNativeAndroidApp()) return;
    if (!lastTrackedPathRef.current) {
      // Primul mount este deja raportat de gtag('config') și fbq('init') + fbq('track', 'PageView')
      lastTrackedPathRef.current = pathname;
      return;
    }
    if (lastTrackedPathRef.current === pathname) return;
    lastTrackedPathRef.current = pathname;

    const prefs = readCookieConsent();
    if (HAS_GOOGLE_TAG && googleConfiguredRef.current) {
      window.gtag?.('event', 'page_view', { page_path: pathname });
    }
    if (HAS_META_PIXEL && prefs?.marketing && typeof window.fbq === 'function') {
      window.fbq('track', 'PageView');
    }
  }, [pathname]);

  return null;
}
