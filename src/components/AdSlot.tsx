'use client';

import { onAuthStateChanged, type User } from 'firebase/auth';
import { ExternalLink, MessageCircle, Phone, Play, Sparkles, Video, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  AD_CTA_OPTIONS,
  buildAdCtaHref,
  extractYoutubeVideoId,
  getYoutubeEmbedUrl,
  getYoutubeThumbnailUrl,
  getReadableCtaTextColor,
  hexToRgba,
  sanitizeHexColor,
  type AdCtaType,
  type AdDisplayMode,
  type AdNativeBgStyle,
  type AdVideoSource,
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
  logoUrl?: string;
  videoSource?: AdVideoSource;
  videoUrl?: string;
  youtubeVideoId?: string;
  videoPosterUrl?: string;
  bgStyle?: AdNativeBgStyle;
  ctaColor?: string;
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
      return 'aspect-[18/5] min-h-[92px] max-h-[116px] md:aspect-[10/1] md:max-h-[100px]';
    case 'category_top':
      return 'aspect-[4/1] md:aspect-[9/1]';
    case 'in_feed':
      return 'aspect-[3/5] md:aspect-[7/9]';
    case 'listing_detail':
      return 'aspect-[18/5] min-h-[92px] max-h-[116px] md:max-h-none';
    default:
      return 'aspect-[18/5]';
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

function getBrandInitials(brandName: string): string {
  const words = (brandName || 'Z')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return (words[0] || 'Z').slice(0, 2).toUpperCase();
}

function getNativeContainerStyle(
  bgStyle: AdNativeBgStyle,
  ctaColor: string
): {
  style: CSSProperties;
  isDarkSurface: boolean;
  className: string;
} {
  if (bgStyle === 'dark') {
    return {
      isDarkSurface: true,
      className: 'shadow-md hover:shadow-lg',
      style: {
        background: `radial-gradient(circle at 92% 14%, ${hexToRgba(ctaColor, 0.22)}, transparent 52%), linear-gradient(135deg, #0F172A 0%, #1E293B 100%)`,
        borderColor: 'rgba(148, 163, 184, 0.24)',
      },
    };
  }

  if (bgStyle === 'accent') {
    return {
      isDarkSurface: false,
      className: 'shadow-sm hover:shadow-md',
      style: {
        background: `linear-gradient(135deg, ${hexToRgba(ctaColor, 0.11)} 0%, ${hexToRgba(ctaColor, 0.04)} 100%)`,
        borderColor: hexToRgba(ctaColor, 0.32),
      },
    };
  }

  // 'light' default
  return {
    isDarkSurface: false,
    className: 'bg-[var(--surface)] border-[var(--border)] shadow-sm hover:shadow-md',
    style: {
      backgroundImage: `radial-gradient(circle at 96% 12%, ${hexToRgba(ctaColor, 0.08)}, transparent 45%)`,
    },
  };
}

function BrandLogoBox({
  logoUrl,
  brandName,
  ctaColor,
  ctaTextColor,
  sizeClass = 'h-12 w-12',
}: {
  logoUrl?: string;
  brandName: string;
  ctaColor: string;
  ctaTextColor: string;
  sizeClass?: string;
}) {
  if (logoUrl) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200/90 bg-white p-1.5 shadow-xs ${sizeClass}`}
      >
        <img
          src={logoUrl}
          alt={`Logo ${brandName}`}
          loading="lazy"
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-xl font-heading text-sm font-extrabold tracking-tight shadow-xs ${sizeClass}`}
      style={{
        backgroundColor: hexToRgba(ctaColor, 0.14),
        color: ctaColor,
        border: `1px solid ${hexToRgba(ctaColor, 0.28)}`,
      }}
      aria-hidden="true"
    >
      <span
        className="flex h-full w-full items-center justify-center rounded-xl"
        style={{
          background: `linear-gradient(135deg, ${ctaColor} 0%, ${hexToRgba(ctaColor, 0.85)} 100%)`,
          color: ctaTextColor,
        }}
      >
        {getBrandInitials(brandName)}
      </span>
    </div>
  );
}


function VideoAdRenderer({
  campaign,
  slot,
  viewportOverride,
  href,
  isExternal,
  ctaMeta,
  ctaColor,
  ctaTextColor,
  onClickTrack,
  className = '',
}: {
  campaign: ServedAdCampaign;
  slot: SingleAdSlotId;
  viewportOverride?: 'desktop' | 'mobile';
  href: string;
  isExternal: boolean;
  ctaMeta: { label: string; isWhatsapp: boolean; isPhone: boolean };
  ctaColor: string;
  ctaTextColor: '#FFFFFF' | '#0F172A';
  onClickTrack?: () => void;
  className?: string;
}) {
  const [isMuted, setIsMuted] = useState(true);
  const [ytPlaying, setYtPlaying] = useState(false);
  const [thumbFallback, setThumbFallback] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const youtubeId = extractYoutubeVideoId(campaign.youtubeVideoId);
  const isYoutube = campaign.videoSource === 'youtube' && Boolean(youtubeId);
  const isUpload = !isYoutube && Boolean(campaign.videoUrl);
  const isStacked = slot === 'in_feed' || viewportOverride === 'mobile';

  useEffect(() => {
    setYtPlaying(false);
    setThumbFallback(false);
  }, [youtubeId, campaign.videoSource]);

  const toggleMute = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
    }
  };

  const renderCtaContent = () => (
    <>
      {ctaMeta.isWhatsapp ? (
        <MessageCircle className="h-4 w-4 shrink-0" />
      ) : ctaMeta.isPhone ? (
        <Phone className="h-4 w-4 shrink-0" />
      ) : (
        <ExternalLink className="h-4 w-4 shrink-0" />
      )}
      <span className="truncate">{ctaMeta.label}</span>
    </>
  );

  // Sub-option 1: Uploaded MP4 / WebM short video (R2)
  if (isUpload && campaign.videoUrl) {
    return (
      <a
        href={href}
        target={isExternal ? '_blank' : undefined}
        rel={isExternal ? 'sponsored noopener noreferrer' : 'sponsored'}
        onClick={onClickTrack}
        aria-label={`${campaign.brandName} — ${campaign.title} (Sponsorizat)`}
        className={`group relative flex overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[var(--surface)] shadow-sm transition hover:shadow-md dark:border-[#1F2937] ${
          isStacked ? 'flex-col' : 'flex-col sm:flex-row sm:items-stretch'
        } ${className}`}
      >
        <div
          className={`relative overflow-hidden bg-[#0B1120] ${
            slot === 'in_feed'
              ? 'aspect-[4/5] w-full'
              : viewportOverride === 'mobile'
                ? 'aspect-video w-full'
                : 'aspect-video w-full sm:w-[240px] md:w-[280px] sm:shrink-0'
          }`}
        >
          <video
            ref={videoRef}
            src={campaign.videoUrl}
            poster={campaign.videoPosterUrl || undefined}
            autoPlay
            muted={isMuted}
            loop
            playsInline
            preload="metadata"
            className="h-full w-full object-cover"
          />
          <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-[#0F172A]/80 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
            <Sparkles className="h-3 w-3" />
            {campaign.badgeText || 'Sponsorizat'}
          </span>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Activează sunetul' : 'Dezactivează sunetul'}
            title={isMuted ? 'Activează sunetul' : 'Dezactivează sunetul'}
            className="absolute right-2.5 top-2.5 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#0F172A]/75 text-white backdrop-blur-sm transition hover:bg-[#0F172A]/95"
          >
            {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5 p-3.5 sm:p-4">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              {campaign.brandName}
            </p>
            <h3 className="mt-0.5 line-clamp-2 font-heading text-sm font-extrabold leading-snug text-[var(--text)] sm:text-base">
              {campaign.title}
            </h3>
            {campaign.subtitle && (
              <p className="mt-1 line-clamp-2 text-xs text-[var(--text-muted)]">
                {campaign.subtitle}
              </p>
            )}
          </div>
          <span
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold shadow-xs transition duration-150 group-hover:brightness-95 ${
              isStacked ? 'w-full' : 'self-start sm:px-5'
            }`}
            style={{ backgroundColor: ctaColor, color: ctaTextColor }}
          >
            {renderCtaContent()}
          </span>
        </div>
      </a>
    );
  }

  // Sub-option 2: Lazy YouTube Embed (youtube-nocookie.com)
  if (isYoutube && youtubeId) {
    const thumbSrc = thumbFallback
      ? '/ads-demo/in-feed-desktop.svg'
      : getYoutubeThumbnailUrl(youtubeId);

    return (
      <article
        className={`relative flex overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[var(--surface)] shadow-sm transition hover:shadow-md dark:border-[#1F2937] ${
          isStacked ? 'flex-col' : 'flex-col sm:flex-row sm:items-stretch'
        } ${className}`}
      >
        <div
          className={`relative overflow-hidden bg-[#0B1120] ${
            slot === 'in_feed'
              ? 'aspect-video w-full'
              : viewportOverride === 'mobile'
                ? 'aspect-video w-full'
                : 'aspect-video w-full sm:w-[260px] md:w-[300px] sm:shrink-0'
          }`}
        >
          {ytPlaying ? (
            <iframe
              src={getYoutubeEmbedUrl(youtubeId)}
              title={campaign.title}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              className="h-full w-full border-0"
            />
          ) : (
            <>
              <img
                src={thumbSrc}
                alt={campaign.title}
                loading="lazy"
                onError={() => setThumbFallback(true)}
                className="h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />
              <button
                type="button"
                onClick={() => setYtPlaying(true)}
                aria-label="Redă video YouTube"
                className="absolute inset-0 m-auto flex h-12 w-12 min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-white/95 text-[#0F172A] shadow-lg backdrop-blur-sm transition hover:scale-105 active:scale-95"
              >
                <Play className="ml-0.5 h-5 w-5 fill-current" />
              </button>
              <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-[#0F172A]/80 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
                <Sparkles className="h-3 w-3" />
                {campaign.badgeText || 'Sponsorizat'}
              </span>
              <span className="absolute bottom-2 right-2 rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur-sm">
                YouTube
              </span>
            </>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5 p-3.5 sm:p-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="truncate text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                {campaign.brandName}
              </p>
              {ytPlaying && (
                <span className="inline-flex shrink-0 items-center rounded-full bg-slate-900/85 px-2 py-0.5 text-[10px] font-semibold text-white dark:bg-slate-700">
                  {campaign.badgeText || 'Sponsorizat'}
                </span>
              )}
            </div>
            <h3 className="mt-0.5 line-clamp-2 font-heading text-sm font-extrabold leading-snug text-[var(--text)] sm:text-base">
              {campaign.title}
            </h3>
            {campaign.subtitle && (
              <p className="mt-1 line-clamp-2 text-xs text-[var(--text-muted)]">
                {campaign.subtitle}
              </p>
            )}
          </div>

          <a
            href={href}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'sponsored noopener noreferrer' : 'sponsored'}
            onClick={onClickTrack}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold shadow-xs transition duration-150 hover:brightness-95 active:scale-[0.99] ${
              isStacked ? 'w-full' : 'self-start sm:px-5'
            }`}
            style={{ backgroundColor: ctaColor, color: ctaTextColor }}
          >
            {renderCtaContent()}
          </a>
        </div>
      </article>
    );
  }

  // Empty preview state (while configuring in wizard/admin before uploading or pasting YouTube link)
  return (
    <div
      className={`relative flex overflow-hidden rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] shadow-xs ${
        isStacked ? 'flex-col' : 'flex-col sm:flex-row sm:items-stretch'
      } ${className}`}
    >
      <div
        className={`relative flex flex-col items-center justify-center gap-2 bg-[#0F172A] px-4 py-6 text-center text-white ${
          slot === 'in_feed'
            ? 'aspect-[4/5] w-full'
            : viewportOverride === 'mobile'
              ? 'aspect-video w-full'
              : 'aspect-video w-full sm:w-[240px] md:w-[280px] sm:shrink-0'
        }`}
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10">
          <Video className="h-6 w-6 text-sky-400" />
        </div>
        <p className="text-xs font-semibold text-slate-200">
          {campaign.videoSource === 'youtube'
            ? 'Lipește un link YouTube valid'
            : 'Încarcă un video MP4 / WebM (max 8 MB)'}
        </p>
        <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white">
          {campaign.badgeText || 'Sponsorizat'}
        </span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5 p-3.5 sm:p-4">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {campaign.brandName}
          </p>
          <h3 className="mt-0.5 line-clamp-2 font-heading text-sm font-extrabold leading-snug text-[var(--text)] sm:text-base">
            {campaign.title}
          </h3>
          {campaign.subtitle && (
            <p className="mt-1 line-clamp-2 text-xs text-[var(--text-muted)]">
              {campaign.subtitle}
            </p>
          )}
        </div>
        <span
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold opacity-90 ${
            isStacked ? 'w-full' : 'self-start sm:px-5'
          }`}
          style={{ backgroundColor: ctaColor, color: ctaTextColor }}
        >
          {renderCtaContent()}
        </span>
      </div>
    </div>
  );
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

  const desktopImg =
    slot === 'listing_detail'
      ? campaign.mobileImageUrl || campaign.desktopImageUrl || ''
      : campaign.desktopImageUrl || campaign.mobileImageUrl || '';
  const mobileImg = campaign.mobileImageUrl || campaign.desktopImageUrl || '';

  const defaultColor = ctaMeta.isWhatsapp ? '#15803D' : '#1668F3';
  const ctaColor = sanitizeHexColor(campaign.ctaColor, defaultColor);
  const ctaTextColor = getReadableCtaTextColor(ctaColor);
  const bgStyle: AdNativeBgStyle =
    campaign.bgStyle === 'accent' || campaign.bgStyle === 'dark' ? campaign.bgStyle : 'light';

  // Mode A: Image Banner
  if (campaign.displayMode === 'banner' && (desktopImg || mobileImg)) {
    const aspectClass =
      viewportOverride === 'mobile'
        ? slot === 'homepage_spotlight'
          ? 'aspect-[18/5] min-h-[92px] max-h-[116px]'
          : slot === 'category_top'
            ? 'aspect-[4/1]'
            : slot === 'in_feed'
              ? 'aspect-[3/5]'
              : 'aspect-[18/5] min-h-[92px] max-h-[116px]'
        : viewportOverride === 'desktop'
          ? slot === 'homepage_spotlight'
            ? 'aspect-[10/1] max-h-[100px]'
            : slot === 'category_top'
              ? 'aspect-[9/1]'
              : slot === 'in_feed'
                ? 'aspect-[7/9]'
                : 'aspect-[18/5]'
          : getSlotAspectClasses(slot);

    return (
      <a
        href={href}
        target={isExternal ? '_blank' : undefined}
        rel={isExternal ? 'sponsored noopener noreferrer' : 'sponsored'}
        onClick={onClickTrack}
        aria-label={`${campaign.brandName} — ${campaign.title} (Sponsorizat)`}
        className={`group relative block w-full overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[var(--surface)] shadow-sm transition hover:shadow-md dark:border-[#1F2937] ${aspectClass} ${className}`}
      >
        {viewportOverride === 'mobile' ? (
          <img
            src={mobileImg}
            alt={campaign.title}
            loading="lazy"
            className="h-full w-full object-cover object-center transition duration-300 group-hover:scale-[1.01]"
          />
        ) : viewportOverride === 'desktop' ? (
          <img
            src={desktopImg}
            alt={campaign.title}
            loading="lazy"
            className="h-full w-full object-cover object-center transition duration-300 group-hover:scale-[1.01]"
          />
        ) : (
          <>
            <img
              src={mobileImg}
              alt={campaign.title}
              loading="lazy"
              className="h-full w-full object-cover object-center md:hidden"
            />
            <img
              src={desktopImg}
              alt={campaign.title}
              loading="lazy"
              className="hidden h-full w-full object-cover object-center md:block transition duration-300 group-hover:scale-[1.01]"
            />
          </>
        )}
        <span className="absolute right-2 top-2 inline-flex items-center rounded-full bg-[#0F172A]/75 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
          {campaign.badgeText || 'Sponsorizat'}
        </span>
      </a>
    );
  }

  // Mode C: Video (Uploaded R2 MP4/WebM or Lazy YouTube)
  if (campaign.displayMode === 'video') {
    return (
      <VideoAdRenderer
        campaign={campaign}
        slot={slot}
        viewportOverride={viewportOverride}
        href={href}
        isExternal={isExternal}
        ctaMeta={ctaMeta}
        ctaColor={ctaColor}
        ctaTextColor={ctaTextColor}
        onClickTrack={onClickTrack}
        className={className}
      />
    );
  }

  // Mode B: Premium Native Banner
  const surface = getNativeContainerStyle(bgStyle, ctaColor);
  const nativeThumb = mobileImg || desktopImg;

  const titleColorClass = surface.isDarkSurface ? 'text-[#F8FAFC]' : 'text-[var(--text)]';
  const subtitleColorClass = surface.isDarkSurface
    ? 'text-[#CBD5E1]'
    : 'text-[var(--text-muted)]';
  const brandColorClass = surface.isDarkSurface
    ? 'text-[#E2E8F0]'
    : 'text-[var(--text-muted)]';
  const badgeClasses = surface.isDarkSurface
    ? 'bg-white/15 text-[#F8FAFC] border border-white/15'
    : 'bg-slate-900/85 text-white dark:bg-slate-700';

  const ctaButton = (fullWidth = false) => (
    <span
      className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold shadow-xs transition duration-150 group-hover:brightness-95 group-active:scale-[0.99] ${
        fullWidth ? 'w-full' : 'sm:px-5'
      }`}
      style={{
        backgroundColor: ctaColor,
        color: ctaTextColor,
      }}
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
  );

  // In-Feed Native Card
  if (slot === 'in_feed') {
    return (
      <article
        className={`group relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border transition ${surface.className} ${className}`}
        style={surface.style}
      >
        <a
          href={href}
          target={isExternal ? '_blank' : undefined}
          rel={isExternal ? 'sponsored noopener noreferrer' : 'sponsored'}
          onClick={onClickTrack}
          className="flex h-full min-w-0 flex-col"
        >
          {nativeThumb ? (
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--surface-muted)]">
              <img
                src={nativeThumb}
                alt={campaign.title}
                loading="lazy"
                className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
              />
              <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
                <Sparkles className="h-3 w-3" />
                {campaign.badgeText || 'Sponsorizat'}
              </span>
            </div>
          ) : (
            <div
              className="h-1.5 w-full shrink-0"
              style={{ backgroundColor: ctaColor }}
              aria-hidden="true"
            />
          )}

          <div className="flex flex-1 min-w-0 flex-col justify-between gap-3.5 p-3.5 sm:p-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <BrandLogoBox
                  logoUrl={campaign.logoUrl}
                  brandName={campaign.brandName}
                  ctaColor={ctaColor}
                  ctaTextColor={ctaTextColor}
                  sizeClass="h-11 w-11"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`truncate text-[11px] font-bold uppercase tracking-wider ${brandColorClass}`}
                    >
                      {campaign.brandName}
                    </span>
                  </div>
                  {!nativeThumb ? (
                    <span
                      className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeClasses}`}
                    >
                      <Sparkles className="h-2.5 w-2.5" />
                      {campaign.badgeText || 'Sponsorizat'}
                    </span>
                  ) : null}
                </div>
              </div>

              <h3
                className={`mt-2.5 line-clamp-2 break-words text-[15px] font-extrabold leading-snug ${titleColorClass}`}
              >
                {campaign.title}
              </h3>
              {campaign.subtitle ? (
                <p
                  className={`mt-1 line-clamp-2 break-words text-xs leading-relaxed ${subtitleColorClass}`}
                >
                  {campaign.subtitle}
                </p>
              ) : null}
            </div>

            {ctaButton(true)}
          </div>
        </a>
      </article>
    );
  }

  // Horizontal Native Banner for homepage_spotlight, category_top, listing_detail
  const isCompactTop = slot === 'category_top';
  const isCompactSpotlight = slot === 'homepage_spotlight';
  const isListingDetail = slot === 'listing_detail';

  return (
    <a
      href={href}
      target={isExternal ? '_blank' : undefined}
      rel={isExternal ? 'sponsored noopener noreferrer' : 'sponsored'}
      onClick={onClickTrack}
      style={surface.style}
      className={`group relative flex min-w-0 flex-col gap-3.5 overflow-hidden rounded-2xl border p-4 transition ${
        isListingDetail
          ? 'sm:p-5'
          : `sm:flex-row sm:items-center sm:justify-between sm:gap-5 ${
              isCompactSpotlight
                ? 'sm:px-4 sm:py-2.5 md:max-h-[100px]'
                : isCompactTop
                  ? 'sm:py-3.5 sm:px-5'
                  : 'sm:p-5'
            }`
      } ${surface.className} ${className}`}
    >
      {/* Subtle left accent bar */}
      <span
        className="absolute bottom-0 left-0 top-0 w-1"
        style={{ backgroundColor: ctaColor }}
        aria-hidden="true"
      />

      <div
        className={`flex min-w-0 flex-1 items-start gap-3.5 pl-1 ${
          isListingDetail ? '' : 'sm:items-center'
        }`}
      >
        <BrandLogoBox
          logoUrl={campaign.logoUrl}
          brandName={campaign.brandName}
          ctaColor={ctaColor}
          ctaTextColor={ctaTextColor}
          sizeClass={
            isCompactSpotlight || isCompactTop
              ? 'h-11 w-11 sm:h-12 sm:w-12'
              : 'h-12 w-12 sm:h-14 sm:w-14'
          }
        />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeClasses}`}
            >
              <Sparkles className="h-2.5 w-2.5" />
              {campaign.badgeText || 'Sponsorizat'}
            </span>
            <span
              className={`truncate text-[11px] font-bold uppercase tracking-wider ${brandColorClass}`}
            >
              {campaign.brandName}
            </span>
          </div>

          <p
            className={`mt-1 break-words font-heading text-[15px] font-extrabold leading-snug sm:text-base ${
              isCompactSpotlight ? 'line-clamp-2 sm:line-clamp-1' : 'line-clamp-2'
            } ${titleColorClass}`}
          >
            {campaign.title}
          </p>
          {campaign.subtitle ? (
            <p
              className={`mt-0.5 break-words text-xs leading-relaxed sm:text-sm ${
                isCompactSpotlight ? 'line-clamp-2 sm:line-clamp-1' : 'line-clamp-2'
              } ${subtitleColorClass}`}
            >
              {campaign.subtitle}
            </p>
          ) : null}
        </div>
      </div>

      <div
        className={`flex shrink-0 items-center ${
          isListingDetail ? 'w-full justify-start pl-1' : 'w-full sm:w-auto'
        }`}
      >
        {ctaButton(false)}
      </div>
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

    async function load(fbUser: User | null) {
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const wantsPreview = searchParams.get('adsPreview') === '1';

        const apiUrl = new URL('/api/ads/serve', window.location.origin);
        apiUrl.searchParams.set('slot', slot);
        if (category) apiUrl.searchParams.set('category', category);
        if (county) apiUrl.searchParams.set('county', county);
        if (wantsPreview) apiUrl.searchParams.set('preview', '1');

        const headers: Record<string, string> = {};
        if (fbUser) {
          const token = await fbUser.getIdToken().catch(() => '');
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

    if (!auth) {
      void load(null);
      return () => {
        cancelled = true;
      };
    }

    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      void load(fbUser);
    });

    return () => {
      cancelled = true;
      unsubscribe();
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
      <AdCreativeRenderer
        campaign={activeCampaign}
        slot={slot}
        onClickTrack={handleClick}
      />
    </div>
  );
}
