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
  type CookiePreferences,
} from '@/lib/analytics';
import { isNativeAndroidApp } from '@/lib/capacitor';

declare global {
  interface Window {
    __zoonaLandingHref?: string;
    __zoonaAttributionLocation?: () => string;
    __zoonaGoogleGaConfigured?: boolean;
    __zoonaGoogleAdsConfigured?: boolean;
    __zoonaGaActive?: boolean;
    __zoonaCampaignHold?: boolean;
    __zoonaBeginCampaignHold?: (names: string[]) => void;
    __zoonaLeftLanding?: boolean;
    __zoonaStripCampaignParams?: () => void;
  }
}

/** URL-ul original de aterizare (cu parametrii de campanie), păstrat doar în memorie. */
function attributionLocation(): string {
  if (typeof window.__zoonaAttributionLocation === 'function') {
    try {
      return window.__zoonaAttributionLocation();
    } catch {
      // fall through
    }
  }
  return window.location.href;
}

function withAttributionUrl(run: () => void): void {
  run();
}

let marketingPixelsRevoked = false;

/** Apply marketing consent changes to pixels that are already loaded. */
function syncMarketingPixels(marketing: boolean): void {
  if (typeof window === 'undefined') return;
  const metaLoaded = typeof window.fbq === 'function';
  const tiktok = window.ttq;

  if (!marketing) {
    if ((metaLoaded || tiktok) && !marketingPixelsRevoked) {
      marketingPixelsRevoked = true;
      if (metaLoaded) {
        try { window.fbq!('consent', 'revoke'); } catch { /* ignore */ }
      }
      if (tiktok) {
        try {
          if (typeof tiktok.revokeConsent === 'function') tiktok.revokeConsent();
          else if (typeof tiktok.holdConsent === 'function') tiktok.holdConsent();
        } catch { /* ignore */ }
        try { tiktok.disableCookie?.(); } catch { /* ignore */ }
      }
    }
    return;
  }

  if (!marketingPixelsRevoked) return;
  marketingPixelsRevoked = false;
  if (metaLoaded) {
    try {
      window.fbq!('consent', 'grant');
      window.fbq!('track', 'PageView');
    } catch { /* ignore */ }
  }
  if (tiktok) {
    try {
      tiktok.enableCookie?.();
      if (typeof tiktok.grantConsent === 'function') tiktok.grantConsent();
      // The initial TikTok page event is sent by ensureTikTokPixelLoaded if it never loaded.
      if (document.getElementById('zoona-tiktok-pixel-script')) tiktok.page();
    } catch { /* ignore */ }
  }
}

function setGoogleDisableFlag(id: string, disabled: boolean): void {
  if (!id) return;
  (window as unknown as Record<string, unknown>)['ga-disable-' + id] = disabled;
}

/**
 * Google Consent Mode v2 — modul „basic”: gtag.js nu se încarcă deloc înainte de acord.
 * GA4 se configurează doar cu acord pentru analitice, Google Ads doar cu acord pentru marketing.
 */
function applyGoogleConsent(prefs: CookiePreferences | null): void {
  if (typeof window === 'undefined' || !HAS_GOOGLE_TAG || isNativeAndroidApp()) return;
  const analyticsGranted = Boolean(prefs?.analytics) && Boolean(GA_ID);
  const marketingGranted = Boolean(prefs?.marketing) && Boolean(GOOGLE_ADS_ID);

  setGoogleDisableFlag(GA_ID, !analyticsGranted);
  setGoogleDisableFlag(GOOGLE_ADS_ID, !marketingGranted);

  if (!analyticsGranted && !marketingGranted) {
    // Nimic încărcat încă: nu inițializăm nimic. Dacă gtag era deja încărcat, trecem pe denied.
    if (window.__zoonaGoogleGaConfigured) window.__zoonaGaActive = false;
    if (typeof window.gtag === 'function' && window.__zoonaGoogleConfigured) {
      updateGoogleConsent(prefs);
    }
    return;
  }

  if (!window.dataLayer) {
    window.dataLayer = [];
  }
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
    window.gtag('consent', 'default', {
      ad_storage: marketingGranted ? 'granted' : 'denied',
      analytics_storage: analyticsGranted ? 'granted' : 'denied',
      ad_user_data: marketingGranted ? 'granted' : 'denied',
      ad_personalization: marketingGranted ? 'granted' : 'denied',
    });
    window.gtag('js', new Date());
  } else {
    updateGoogleConsent(prefs);
  }

  const full = attributionLocation();
  const pagePath = window.location.pathname + window.location.search;
  window.gtag('set', { page_location: full, page_path: pagePath });

  if (analyticsGranted && !window.__zoonaGoogleGaConfigured) {
    window.gtag('config', GA_ID, { anonymize_ip: true, send_page_view: true, page_location: full, transport_type: 'beacon' });
    window.__zoonaGoogleGaConfigured = true;
    window.__zoonaFlushPageView?.();
  } else if (analyticsGranted && window.__zoonaGoogleGaConfigured && window.__zoonaGaActive === false) {
    // Re-acordare după retragere în aceeași pagină.
    window.gtag('event', 'page_view', { page_location: full, page_path: pagePath, transport_type: 'beacon' });
    window.__zoonaFlushPageView?.();
  }
  if (analyticsGranted) window.__zoonaGaActive = true;
  else if (window.__zoonaGoogleGaConfigured) window.__zoonaGaActive = false;

  if (marketingGranted && !window.__zoonaGoogleAdsConfigured) {
    window.gtag('config', GOOGLE_ADS_ID, { page_location: full });
    window.__zoonaGoogleAdsConfigured = true;
  }

  window.__zoonaGoogleConfigured = Boolean(window.__zoonaGoogleGaConfigured || window.__zoonaGoogleAdsConfigured);

  const scriptId = 'zoona-gtag-script';
  const primaryId = analyticsGranted ? GA_ID : GOOGLE_ADS_ID;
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

  // Zoona sends its own PageView on load and on every route change.
    // Disable Meta's automatic PageViews, which also fire when campaign
    // parameters are temporarily restored or removed from the address bar.
    window.fbq!.disablePushState = true;

    const scriptId = 'zoona-meta-pixel-script';
  if (!document.getElementById(scriptId)) {
    const script = document.createElement('script');
    script.id = scriptId;
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(script);
    withAttributionUrl(() => {
      window.fbq!('init', META_PIXEL_ID);
      window.fbq!('track', 'PageView', {}, { event_source_url: attributionLocation(), referrer: document.referrer });
    });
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
    ttq.methods = ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready', 'alias', 'group', 'enableCookie', 'disableCookie', 'holdConsent', 'revokeConsent', 'grantConsent'];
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
    withAttributionUrl(() => {
      window.ttq!.load?.(TIKTOK_PIXEL_ID);
      window.ttq!.page({ url: attributionLocation(), referrer: document.referrer });
    });
  }
}

export function AnalyticsScripts() {
  const pathname = usePathname();
  const lastTrackedPathRef = useRef<string>('');

  useEffect(() => {
    if (!HAS_ANY_TRACKING || isNativeAndroidApp()) return;

    const applyConsent = () => {
      if (isNativeAndroidApp()) return;
      const prefs = readCookieConsent();
      // Let the tracking scripts read native click IDs (gclid, fbclid) from the address bar.
      const starting: string[] = [];
      if (HAS_GOOGLE_TAG && GA_ID && prefs?.analytics &&
          (!window.__zoonaGoogleGaConfigured || window.__zoonaGaActive === false)) starting.push('ga');
      if (HAS_GOOGLE_TAG && GOOGLE_ADS_ID && prefs?.marketing &&
          !window.__zoonaGoogleAdsConfigured) starting.push('ads');
      if (HAS_META_PIXEL && prefs?.marketing && !document.getElementById('zoona-meta-pixel-script')) starting.push('meta');
      if (starting.length) window.__zoonaBeginCampaignHold?.(starting);
      else if (!prefs?.analytics && !prefs?.marketing && window.__zoonaCampaignHold) window.__zoonaStripCampaignParams?.();

      if (HAS_GOOGLE_TAG) {
        applyGoogleConsent(prefs);
      }

      syncMarketingPixels(Boolean(prefs?.marketing));

      if (HAS_META_PIXEL && prefs?.marketing) {
        ensureMetaPixelLoaded();
      }

      if (HAS_TIKTOK_PIXEL && prefs?.marketing) {
        ensureTikTokPixelLoaded();
      }
    };

    applyConsent();

    const onConsentUpdated = () => applyConsent();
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
    window.__zoonaLeftLanding = true;
    if (window.__zoonaCampaignHold) window.__zoonaStripCampaignParams?.();

    const prefs = readCookieConsent();
    const googleAllowed =
      (Boolean(prefs?.analytics) && window.__zoonaGoogleGaConfigured) ||
      (Boolean(prefs?.marketing) && window.__zoonaGoogleAdsConfigured);
    if (HAS_GOOGLE_TAG && googleAllowed) {
      window.gtag?.('set', { page_location: window.location.href, page_path: pathname });
      window.gtag?.('event', 'page_view', { page_location: window.location.href, page_path: pathname, transport_type: 'beacon' });
      window.__zoonaFlushPageView?.();
    }
    const marketingNow = readCookieConsent()?.marketing === true;
    if (HAS_META_PIXEL && marketingNow && typeof window.fbq === 'function') {
      window.fbq('track', 'PageView');
    }
    if (marketingNow && canSendTikTok()) {
      window.ttq?.page();
    }
  }, [pathname]);

  return null;
}
