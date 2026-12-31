'use client';

import { useEffect } from 'react';
import { isAndroidWebViewOrNative } from '@/lib/capacitor';

declare global {
  interface Window {
    __zoonaLandingCounted?: boolean;
  }
}

function clip(value: string | null): string {
  return (value || '').trim().toLowerCase().slice(0, 64);
}

export function AdLandingBeacon() {
  useEffect(() => {
    if (typeof window === 'undefined' || isAndroidWebViewOrNative()) return;
    try {
      countLanding();
    } finally {
      if (typeof window !== 'undefined' && !window.__zoonaCampaignHold) {
        window.__zoonaStripCampaignParams?.();
      }
    }

    function countLanding() {
    if (typeof window === 'undefined' || isAndroidWebViewOrNative()) return;
    // Fără stocare pe dispozitiv: URL-ul original de aterizare este păstrat doar în memorie
    // (scriptul din <head> scoate parametrii de campanie din adresă), iar dublurile din
    // aceeași pagină sunt oprite de un flag în memorie.
    if (window.__zoonaLandingCounted) return;

    let landingHref = window.location.href;
    try {
      if (window.__zoonaLandingHref) landingHref = window.__zoonaLandingHref;
    } catch {
      // ignore
    }
    let params: URLSearchParams;
    let landingPath = window.location.pathname || '/';
    try {
      const landingUrl = new URL(landingHref, window.location.origin);
      params = landingUrl.searchParams;
      landingPath = landingUrl.pathname || '/';
    } catch {
      params = new URLSearchParams(window.location.search);
    }
    const utmSource = clip(params.get('utm_source'));
    const utmMedium = clip(params.get('utm_medium'));
    const utmCampaign = clip(params.get('utm_campaign'));
    const hasTtclid = Boolean(params.get('ttclid'));
    const hasGclid = Boolean(params.get('gclid'));
    const hasFbclid = Boolean(params.get('fbclid'));
    if (!utmSource && !utmMedium && !utmCampaign && !hasTtclid && !hasGclid && !hasFbclid) return;
    window.__zoonaLandingCounted = true;
    // If the browser reloads while the campaign URL is briefly visible, don't count it again.
    try {
      const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      if (navigation?.type === 'reload') return;
    } catch {
      // Navigation timing is optional.
    }

    const ua = navigator.userAgent || '';
    const payload = JSON.stringify({
      utm_source: utmSource,
      utm_medium: utmMedium,
      utm_campaign: utmCampaign,
      hasTtclid,
      hasGclid,
      hasFbclid,
      path: landingPath,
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
    }
  }, []);

  return null;
}
