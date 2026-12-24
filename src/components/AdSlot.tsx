'use client';

import { ExternalLink, MessageCircle, Phone, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AD_CTA_OPTIONS,
  buildAdCtaHref,
  type AdCtaType,
  type AdDisplayMode,
  type SingleAdSlotId,
} from '@/lib/ads';
import { auth } from '@/lib/firebase';

export interface ServedAdCampaign {
  id: string;
  slot: string;
  displayMode: AdDisplayMode;
  title: string;
  subtitle?: string;
  brandName: string;
  badgeText?: string;
  desktopImageUrl?: string;
  mobileImageUrl?: string;
  ctaType: AdCtaType;
  ctaValue: string;
  ctaButtonText?: string;
}

interface AdSlotProps {
  slot: SingleAdSlotId;
  category?: string;
  county?: string;
  slotIndex?: number;
  className?: string;
}

function getSlotAspectClasses(slot: SingleAdSlotId): string {
  switch (slot) {
    case 'homepage_spotlight':
      return 'aspect-[16/9] md:aspect-[4/1]';
    case 'category_top':
      return 'aspect-[3/1] md:aspect-[6/1]';
    case 'in_feed':
      return 'aspect-[16/10]';
    case 'listing_detail':
      return 'aspect-[16/9] md:aspect-[97/25]';
    default:
      return 'aspect-[16/9]';
  }
}

function getCtaMeta(ctaType: AdCtaType, customText?: string) {
  const opt = AD_CTA_OPTIONS.find((o) => o.id === ctaType) || AD_CTA_OPTIONS[0];
  return {
    label: (customText || '').trim() || opt.defaultButtonText,
    isWhatsapp: ctaType === 'whatsapp',
    isPhone: ctaType === 'phone',
  };
}

export function AdCreativeRenderer({
  campaign,
  slot,
  viewportOverride,
  onClickTrack,
  className = '',
}: {
  campaign: ServedAdCampaign;
  slot: SingleAdSlotId;
  viewportOverride?: 'desktop' | 'mobile';
  onClickTrack?: () => void;
  className?: string;
}) {
  const href = buildAdCtaHref(campaign.ctaType, campaign.ctaValue);
  const ctaMeta = getCtaMeta(campaign.ctaType, campaign.ctaButtonText);
  const isExternal = href.startsWith('http');

  const desktopImg = campaign.desktopImageUrl || campaign.mobileImageUrl || '';
  const mobileImg = campaign.mobileImageUrl || campaign.desktopImageUrl || '';

  const ctaBtnClass = ctaMeta.isWhatsapp
    ? 'bg-[#15803D] text-white hover:bg-[#166534]'
    : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]';

  if (campaign.displayMode === 'banner' && (desktopImg || mobileImg)) {
    const aspectClass =
      viewportOverride === 'mobile'
        ? slot === 'category_top'
          ? 'aspect-[3/1]'
          : slot === 'in_feed'
            ? 'aspect-[16/10]'
            : 'aspect-[16/9]'
        : viewportOverride === 'desktop'
          ? slot === 'homepage_spotlight'
            ? 'aspect-[4/1]'
            : slot === 'category_top'
              ? 'aspect-[6/1]'
              : slot === 'listing_detail'
                ? 'aspect-[97/25]'
                : 'aspect-[16/10]'
          : getSlotAspectClasses(slot);

    return (
      <a
        href={href}
        target={isExternal ? '_blank' : undefined}
        rel={isExternal ? 'sponsored noopener noreferrer' : 'sponsored'}
        onClick={onClickTrack}
        aria-label={`${campaign.brandName} — ${campaign.title} (Sponsorizat)`}
        className={`group relative block w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm transition hover:shadow-md ${aspectClass} ${className}`}
      >
        {viewportOverride === 'mobile' ? (
          <img
            src={mobileImg}
            alt={campaign.title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.01]"
          />
        ) : viewportOverride === 'desktop' ? (
          <img
            src={desktopImg}
            alt={campaign.title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.01]"
          />
        ) : (
          <>
            <img
              src={mobileImg}
              alt={campaign.title}
              loading="lazy"
              className="h-full w-full object-cover md:hidden"
            />
            <img
              src={desktopImg}
              alt={campaign.title}
              loading="lazy"
              className="hidden h-full w-full object-cover md:block transition duration-300 group-hover:scale-[1.01]"
            />
          </>
        )}
        <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
          {campaign.badgeText || 'Sponsorizat'}
        </span>
      </a>
    );
  }

  // Mode B: Native Zoona card / banner
  const isCardFeed = slot === 'in_feed';
  const nativeThumb = mobileImg || desktopImg;

  if (isCardFeed) {
    return (
      <article
        className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border border-blue-200/80 bg-[var(--surface)] shadow-sm transition hover:border-blue-300 hover:shadow-md dark:border-blue-900/60 ${className}`}
      >
        <a
          href={href}
          target={isExternal ? '_blank' : undefined}
          rel={isExternal ? 'sponsored noopener noreferrer' : 'sponsored'}
          onClick={onClickTrack}
          className="flex h-full flex-col"
        >
          {nativeThumb ? (
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--surface-muted)]">
              <img
                src={nativeThumb}
                alt={campaign.title}
                loading="lazy"
                className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
              />
              <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
                <Sparkles className="h-3 w-3" />
                {campaign.badgeText || 'Sponsorizat'}
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between border-b border-[var(--border)] bg-blue-50/70 px-3.5 py-2.5 dark:bg-blue-950/30">
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                <Sparkles className="h-3 w-3" />
                {campaign.badgeText || 'Sponsorizat'}
              </span>
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                {campaign.brandName}
              </span>
            </div>
          )}

          <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400">
                {campaign.brandName}
              </p>
              <h3 className="mt-1 line-clamp-2 text-[15px] font-bold leading-snug text-[var(--text)]">
                {campaign.title}
              </h3>
              {campaign.subtitle ? (
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)]">
                  {campaign.subtitle}
                </p>
              ) : null}
            </div>

            <span
              className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${ctaBtnClass}`}
            >
              {ctaMeta.isWhatsapp ? (
                <MessageCircle className="h-4 w-4 shrink-0" />
              ) : ctaMeta.isPhone ? (
                <Phone className="h-4 w-4 shrink-0" />
              ) : (
                <ExternalLink className="h-4 w-4 shrink-0" />
              )}
              <span className="truncate">{ctaMeta.label}</span>
            </span>
          </div>
        </a>
      </article>
    );
  }

  // Horizontal Native Banner for homepage_spotlight, category_top, listing_detail
  return (
    <a
      href={href}
      target={isExternal ? '_blank' : undefined}
      rel={isExternal ? 'sponsored noopener noreferrer' : 'sponsored'}
      onClick={onClickTrack}
      className={`group flex flex-col gap-3 rounded-2xl border border-blue-200/80 bg-[var(--surface)] p-3.5 shadow-sm transition hover:border-blue-300 hover:shadow-md dark:border-blue-900/60 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-4 ${className}`}
    >
      <div className="flex min-w-0 items-center gap-3.5">
        {nativeThumb ? (
          <img
            src={nativeThumb}
            alt={campaign.title}
            loading="lazy"
            className="h-16 w-24 shrink-0 rounded-xl object-cover bg-[var(--surface-muted)] sm:h-20 sm:w-32"
          />
        ) : (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-300">
            <Sparkles className="h-6 w-6" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-slate-900/85 px-2 py-0.5 text-[11px] font-semibold text-white dark:bg-slate-700">
              {campaign.badgeText || 'Sponsorizat'}
            </span>
            <span className="truncate text-xs font-semibold text-[var(--text-muted)]">
              {campaign.brandName}
            </span>
          </div>
          <p className="mt-1 line-clamp-1 text-[15px] font-bold text-[var(--text)] sm:text-base">
            {campaign.title}
          </p>
          {campaign.subtitle ? (
            <p className="mt-0.5 line-clamp-1 text-xs text-[var(--text-muted)] sm:text-sm">
              {campaign.subtitle}
            </p>
          ) : null}
        </div>
      </div>

      <span
        className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition sm:px-5 ${ctaBtnClass}`}
      >
        {ctaMeta.isWhatsapp ? (
          <MessageCircle className="h-4 w-4 shrink-0" />
        ) : ctaMeta.isPhone ? (
          <Phone className="h-4 w-4 shrink-0" />
        ) : (
          <ExternalLink className="h-4 w-4 shrink-0" />
        )}
        <span className="whitespace-nowrap">{ctaMeta.label}</span>
      </span>
    </a>
  );
}

export default function AdSlot({
  slot,
  category = '',
  county = '',
  slotIndex = 0,
  className = '',
}: AdSlotProps) {
  const [campaigns, setCampaigns] = useState<ServedAdCampaign[]>([]);
  const [visible, setVisible] = useState(false);
  const [isPreview, setIsPreview] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const trackedImpressions = useRef<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const wantsPreview = searchParams.get('adsPreview') === '1';

        const apiUrl = new URL('/api/ads/serve', window.location.origin);
        apiUrl.searchParams.set('slot', slot);
        if (category) apiUrl.searchParams.set('category', category);
        if (county) apiUrl.searchParams.set('county', county);
        if (wantsPreview) apiUrl.searchParams.set('preview', '1');

        const headers: Record<string, string> = {};
        if (wantsPreview && auth?.currentUser) {
          const token = await auth.currentUser.getIdToken().catch(() => '');
          if (token) headers.Authorization = `Bearer ${token}`;
        }

        const res = await fetch(apiUrl.toString(), { headers });
        if (!res.ok) return;
        const data = (await res.json()) as {
          visible?: boolean;
          previewMode?: boolean;
          campaigns?: ServedAdCampaign[];
        };

        if (!cancelled) {
          setVisible(Boolean(data.visible));
          setIsPreview(Boolean(data.previewMode));
          setCampaigns(Array.isArray(data.campaigns) ? data.campaigns : []);
        }
      } catch {
        // fail closed (0 px)
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [slot, category, county]);

  const activeCampaign = useMemo(() => {
    if (!visible || campaigns.length === 0) return null;
    return campaigns[slotIndex % campaigns.length] || campaigns[0];
  }, [visible, campaigns, slotIndex]);

  useEffect(() => {
    if (!activeCampaign || isPreview) return;
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !trackedImpressions.current.has(activeCampaign.id)) {
            trackedImpressions.current.add(activeCampaign.id);
            fetch('/api/ads/track', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ campaignId: activeCampaign.id, event: 'impression' }),
              keepalive: true,
            }).catch(() => {});
            observer.disconnect();
          }
        }
      },
      { threshold: 0.4 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [activeCampaign, isPreview]);

  if (!activeCampaign) {
    return null;
  }

  const handleClick = () => {
    if (isPreview) return;
    const payload = JSON.stringify({ campaignId: activeCampaign.id, event: 'click' });
    if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
      navigator.sendBeacon(
        '/api/ads/track',
        new Blob([payload], { type: 'application/json' })
      );
    } else {
      fetch('/api/ads/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    }
  };

  return (
    <div ref={containerRef} className={className}>
      {isPreview ? (
        <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
          Previzualizare Admin (?adsPreview=1)
        </div>
      ) : null}
      <AdCreativeRenderer
        campaign={activeCampaign}
        slot={slot}
        onClickTrack={handleClick}
      />
    </div>
  );
}
