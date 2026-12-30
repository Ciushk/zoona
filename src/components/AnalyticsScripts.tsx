'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  GA_ID,
  GOOGLE_ADS_ID,
  HAS_ANY_TRACKING,
  HAS_GOOGLE_TAG,
  HAS_META_PIXEL,
  HAS_TIKTOK_PIXEL,
  META_PIXEL_ID,
  TIKTOK_PIXEL_ID,
  canSendTikTok,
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
    // Google Consent Mode v2 — citește consimțământul salvat înainte de default/config,
    // ca primul session_start/page_view să nu plece denied dacă utilizatorul a acceptat deja.
    const stored = readCookieConsent();
    const analyticsGranted = Boolean(stored?.analytics);
    const marketingGranted = Boolean(stored?.marketing);
    window.gtag('consent', 'default', {
      ad_storage: marketingGranted ? 'granted' : 'denied',
      analytics_storage: analyticsGranted ? 'granted' : 'denied',
      ad_user_data: marketingGranted ? 'granted' : 'denied',
      ad_personalization: marketingGranted ? 'granted' : 'denied',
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


function ensureTikTokPixelLoaded(): void {
  if (typeof window === 'undefined' || !HAS_TIKTOK_PIXEL || isNativeAndroidApp()) return;
  if (!readCookieConsent()?.marketing) return;

  if (!window.ttq) {
    const w = window as Window & { ttq?: any; TiktokAnalyticsObject?: string };
    w.TiktokAnalyticsObject = 'ttq';
    const ttq: any = [];
    w.ttq = ttq;
    ttq.methods = ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready', 'alias', 'group', 'enableCookie', 'disableCookie'];
    ttq.setAndDefer = function (target: any, method: string) {
      target[method] = function () {
        // eslint-disable-next-line prefer-rest-params
        target.push([method].concat(Array.prototype.slice.call(arguments, 0)));
      };
    };
    for (let i = 0; i < ttq.methods.length; i++) ttq.setAndDefer(ttq, ttq.methods[i]);
    ttq.load = function (id: string) {
      const src = 'https://analytics.tiktok.com/i18n/pixel/events.js';
      ttq._i = ttq._i || {};
      ttq._i[id] = [];
      ttq._i[id]._u = src;
      ttq._t = ttq._t || {};
      ttq._t[id] = +new Date();
      ttq._o = ttq._o || {};
      ttq._o[id] = {};
      const script = document.createElement('script');
      script.id = 'zoona-tiktok-pixel-script';
      script.type = 'text/javascript';
      script.async = true;
      script.src = src + '?sdkid=' + encodeURIComponent(id) + '&lib=ttq';
      const first = document.getElementsByTagName('script')[0];
      first?.parentNode?.insertBefore(script, first);
    };
  }

  if (!document.getElementById('zoona-tiktok-pixel-script')) {
    window.ttq!.load?.(TIKTOK_PIXEL_ID);
    window.ttq!.page();
  }
}

export function AnalyticsScripts() {
  const pathname = usePathname();
  const googleConfiguredRef = useRef(false);
  const lastTrackedPathRef = useRef<string>('');
  const grantedAcceptPageViewRef = useRef<string>('');

  useEffect(() => {
    if (!HAS_ANY_TRACKING || isNativeAndroidApp()) return;

    const applyConsent = (fromEvent = false) => {
      if (isNativeAndroidApp()) return;
      const prefs = readCookieConsent();

      if (HAS_GOOGLE_TAG) {
        ensureGtagInitialized();
        if (window.__zoonaGoogleConfigured && !googleConfiguredRef.current) {
          googleConfiguredRef.current = true;
        }
        if (fromEvent || !window.__zoonaGoogleConfigured) {
          window.gtag?.('set', { page_location: window.location.href, page_path: window.location.pathname + window.location.search });
          updateGoogleConsent(prefs);
        }

        // Configurează GA4/Google Ads întotdeauna cu Consent Mode v2:
        // fără consimțământ trimite doar ping-uri cookieless (gcs=G100) pentru atribuire (ex. trafic fb / paid).
        if (!googleConfiguredRef.current) {
          if (GA_ID) {
            window.gtag?.('config', GA_ID, { anonymize_ip: true, send_page_view: true, page_location: window.location.href, transport_type: 'beacon' });
            window.__zoonaFlushPageView?.();
          }
          if (GOOGLE_ADS_ID) {
            window.gtag?.('config', GOOGLE_ADS_ID, { page_location: window.location.href });
          }
          googleConfiguredRef.current = true;
        }
      }

      if (
        fromEvent &&
        HAS_GOOGLE_TAG &&
        prefs?.analytics &&
        googleConfiguredRef.current &&
        grantedAcceptPageViewRef.current !== (prefs.updatedAt || 'accepted')
      ) {
        grantedAcceptPageViewRef.current = prefs.updatedAt || 'accepted';
        window.gtag?.('event', 'page_view', { page_location: window.location.href, page_path: window.location.pathname + window.location.search, transport_type: 'beacon' });
        window.__zoonaFlushPageView?.();
      }

      if (HAS_META_PIXEL && prefs?.marketing) {
        ensureMetaPixelLoaded();
      }

      if (HAS_TIKTOK_PIXEL && prefs?.marketing) {
        ensureTikTokPixelLoaded();
      } else if (window.ttq && typeof window.ttq.disableCookie === 'function' && !prefs?.marketing) {
        window.ttq.disableCookie();
      }
    };

    applyConsent();

    const onConsentUpdated = () => applyConsent(true);
    window.addEventListener('zoona:cookie-consent-updated', onConsentUpdated);
    return () => {
      window.removeEventListener('zoona:cookie-consent-updated', onConsentUpdated);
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
      window.gtag?.('set', { page_location: window.location.href, page_path: pathname });
      window.gtag?.('event', 'page_view', { page_location: window.location.href, page_path: pathname, transport_type: 'beacon' });
      window.__zoonaFlushPageView?.();
    }
    if (HAS_META_PIXEL && prefs?.marketing && typeof window.fbq === 'function') {
      window.fbq('track', 'PageView');
    }
    if (canSendTikTok()) {
      window.ttq?.page();
    }
  }, [pathname]);

  return null;
}
