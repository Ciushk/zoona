'use client';

import React, { useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { Building2, ExternalLink } from 'lucide-react';
import { ADS_CONFIG, hasMarketingConsent, type SponsoredAd } from '@/lib/ads';

interface InFeedAdCardProps {
  viewMode: 'grid' | 'list';
  ad?: SponsoredAd;
  provider: 'direct' | 'adsense';
}

function trackAdEvent(adId: string, event: 'impression' | 'click') {
  if (!ADS_CONFIG.enabled || !adId) return;
  const payload = JSON.stringify({ adId, event });
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon('/api/ads/track', blob);
      return;
    }
  } catch {
    // fallback to fetch
  }
  fetch('/api/ads/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
    keepalive: true,
  }).catch(() => {
    // ignore network tracking errors
  });
}

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

export function InFeedAdCard({ viewMode, ad, provider }: InFeedAdCardProps) {
  const cardRef = useRef<HTMLElement | null>(null);
  const impressionSentRef = useRef(false);
  const adsensePushedRef = useRef(false);
  const [marketingAllowed, setMarketingAllowed] = useState(false);

  useEffect(() => {
    if (!ADS_CONFIG.enabled) return;
    setMarketingAllowed(hasMarketingConsent());
    const onConsentUpdate = () => setMarketingAllowed(hasMarketingConsent());
    window.addEventListener('zoona:cookie-consent-updated', onConsentUpdate);
    return () => window.removeEventListener('zoona:cookie-consent-updated', onConsentUpdate);
  }, []);

  // Track impression once for direct ads when card enters viewport
  useEffect(() => {
    if (!ADS_CONFIG.enabled || provider !== 'direct' || !ad?.id || impressionSentRef.current) {
      return;
    }
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          impressionSentRef.current = true;
          trackAdEvent(ad.id, 'impression');
          observer.disconnect();
        }
      },
      { threshold: 0.4 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [provider, ad?.id]);

  // Push AdSense slot when enabled & marketing consent granted
  useEffect(() => {
    if (
      !ADS_CONFIG.enabled ||
      provider !== 'adsense' ||
      !marketingAllowed ||
      !ADS_CONFIG.adsenseClient ||
      adsensePushedRef.current
    ) {
      return;
    }
    const slot =
      viewMode === 'list' ? ADS_CONFIG.adsenseSlotList : ADS_CONFIG.adsenseSlotGrid;
    if (!slot) return;

    try {
      adsensePushedRef.current = true;
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // ignore adsense push errors before script loads
    }
  }, [provider, marketingAllowed, viewMode]);

  // Hard guard: never render anything when ads are disabled
  if (!ADS_CONFIG.enabled) {
    return null;
  }

  // AdSense mode
  if (provider === 'adsense') {
    const slot =
      viewMode === 'list' ? ADS_CONFIG.adsenseSlotList : ADS_CONFIG.adsenseSlotGrid;
    if (!marketingAllowed || !ADS_CONFIG.adsenseClient || !slot) {
      return null;
    }

    return (
      <>
        <Script
          id="zoona-adsense-script"
          async
          strategy="afterInteractive"
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADS_CONFIG.adsenseClient}`}
          crossOrigin="anonymous"
        />
        <article
          className={
            viewMode === 'list'
              ? 'relative flex min-h-[134px] items-center justify-center overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2.5 sm:min-h-[170px] sm:p-3'
              : 'flex h-full min-h-[268px] flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3'
          }
          aria-label="Publicitate"
        >
          <div className="mb-1.5 flex w-full items-center justify-between">
            <span className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--text-subtle)]">
              Publicitate
            </span>
          </div>
          <div className="flex w-full flex-1 items-center justify-center overflow-hidden">
            <ins
              className="adsbygoogle block w-full"
              style={{ display: 'block' }}
              data-ad-client={ADS_CONFIG.adsenseClient}
              data-ad-slot={slot}
              data-ad-format="fluid"
              data-full-width-responsive="true"
            />
          </div>
        </article>
      </>
    );
  }

  // Direct Sponsored Ad mode
  if (!ad) return null;

  const handleAdClick = () => {
    trackAdEvent(ad.id, 'click');
  };

  if (viewMode === 'list') {
    return (
      <article
        ref={cardRef}
        className="group relative flex gap-3 overflow-hidden rounded-2xl border border-[var(--primary)]/20 bg-[var(--surface)] p-2.5 transition hover:shadow-md sm:gap-4 sm:p-3"
      >
        <a
          href={ad.targetUrl}
          target="_blank"
          rel="noopener noreferrer sponsored"
          onClick={handleAdClick}
          className="relative h-28 w-28 shrink-0 overflow-hidden rounded-xl bg-[var(--surface-muted)] sm:h-36 sm:w-44"
        >
          <img
            src={ad.imageUrl}
            alt={ad.title}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
            loading="lazy"
          />
          <span className="absolute left-2 top-2 rounded-md bg-[#0F172A]/80 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur-sm">
            Sponsorizat
          </span>
        </a>

        <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
          <div>
            <a
              href={ad.targetUrl}
              target="_blank"
              rel="noopener noreferrer sponsored"
              onClick={handleAdClick}
              className="block min-w-0"
            >
              <h3 className="line-clamp-2 font-heading text-sm font-semibold leading-snug text-[var(--text)] transition group-hover:text-[var(--primary)] sm:text-base">
                {ad.title}
              </h3>
            </a>

            {ad.subtitle && (
              <p className="mt-1 hidden text-xs text-[var(--text-muted)] sm:line-clamp-1">
                {ad.subtitle}
              </p>
            )}

            {ad.priceLabel && (
              <p className="mt-1 font-heading text-sm font-extrabold text-[var(--text)] sm:mt-1.5 sm:text-lg">
                {ad.priceLabel}
              </p>
            )}
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[var(--text-muted)] sm:mt-2">
            <span className="inline-flex min-w-0 items-center gap-1 truncate">
              <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
              <span className="truncate">{ad.advertiserName}</span>
            </span>
            <a
              href={ad.targetUrl}
              target="_blank"
              rel="noopener noreferrer sponsored"
              onClick={handleAdClick}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--primary-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-white sm:rounded-xl sm:px-3 sm:py-1.5 sm:text-xs"
            >
              <span>{ad.ctaLabel || 'Vezi oferta'}</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </article>
    );
  }

  // Grid mode (exact geometry match with ListingCard)
  return (
    <article
      ref={cardRef}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--primary)]/20 bg-[var(--surface)] transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <a
        href={ad.targetUrl}
        target="_blank"
        rel="noopener noreferrer sponsored"
        onClick={handleAdClick}
        className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--surface-muted)]"
      >
        <img
          src={ad.imageUrl}
          alt={ad.title}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          loading="lazy"
        />
        <span className="absolute left-2.5 top-2.5 rounded-md bg-[#0F172A]/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur-sm">
          Sponsorizat
        </span>
      </a>

      <div className="flex flex-1 flex-col justify-between p-3">
        <div>
          <a
            href={ad.targetUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            onClick={handleAdClick}
            className="block"
          >
            <h3 className="line-clamp-2 font-heading text-sm font-semibold leading-snug text-[var(--text)] transition group-hover:text-[var(--primary)]">
              {ad.title}
            </h3>
          </a>

          {ad.subtitle && (
            <p className="mt-1 line-clamp-1 text-xs text-[var(--text-muted)]">
              {ad.subtitle}
            </p>
          )}

          {ad.priceLabel && (
            <p className="mt-2 font-heading text-base font-extrabold text-[var(--text)]">
              {ad.priceLabel}
            </p>
          )}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2 text-[11px] text-[var(--text-subtle)]">
          <span className="inline-flex min-w-0 items-center gap-1">
            <Building2 className="h-3 w-3 shrink-0 text-[var(--primary)]" />
            <span className="truncate">{ad.advertiserName}</span>
          </span>
          <a
            href={ad.targetUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            onClick={handleAdClick}
            className="inline-flex shrink-0 items-center gap-1 font-bold text-[var(--primary)] hover:underline"
          >
            <span>{ad.ctaLabel || 'Vezi oferta'}</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </article>
  );
}
