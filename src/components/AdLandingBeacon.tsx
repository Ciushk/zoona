'use client';

import { useEffect } from 'react';
import { isNativeAndroidApp } from '@/lib/capacitor';

const SESSION_KEY = 'zoona_landing_seen';

function clip(value: string | null): string {
  return (value || '').trim().toLowerCase().slice(0, 64);
}

export function AdLandingBeacon() {
  useEffect(() => {
    if (typeof window === 'undefined' || isNativeAndroidApp()) return;
    try {
      if (sessionStorage.getItem(SESSION_KEY)) return;
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const utmSource = clip(params.get('utm_source'));
    const utmMedium = clip(params.get('utm_medium'));
    const utmCampaign = clip(params.get('utm_campaign'));
    const hasTtclid = Boolean(params.get('ttclid'));
    const hasGclid = Boolean(params.get('gclid'));
    const hasFbclid = Boolean(params.get('fbclid'));
    if (!utmSource && !utmMedium && !utmCampaign && !hasTtclid && !hasGclid && !hasFbclid) return;

    const ua = navigator.userAgent || '';
    const payload = JSON.stringify({
      utm_source: utmSource,
      utm_medium: utmMedium,
      utm_campaign: utmCampaign,
      hasTtclid,
      hasGclid,
      hasFbclid,
      path: window.location.pathname || '/',
      isTikTokInApp: /tiktok|musical_ly|bytedance/i.test(ua),
      isFbInApp: /FBAN|FBAV|FB_IAB|Instagram/i.test(ua),
    });

    try {
      const blob = new Blob([payload], { type: 'application/json' });
      if (navigator.sendBeacon && navigator.sendBeacon('/api/metrics/landing', blob)) return;
    } catch {
      // fall through
    }
    void fetch('/api/metrics/landing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  }, []);

  return null;
}
