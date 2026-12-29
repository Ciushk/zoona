'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  Heart,
  MapPin,
  Truck,
} from 'lucide-react';
import { getCategoryById } from '@/lib/categories';
import { getCategoryUx } from '@/lib/category-ux';
import {
  formatRelativeTimeRo,
  getInitials,
  getListingPriceDisplay,
} from '@/lib/diacritics';
import { fetchFirestoreListingById } from '@/lib/firestore-service';
import { isListingPromoted, isListingTopBadge } from '@/lib/listing-lifecycle';
import type { Listing } from '@/lib/types';
import { CategoryIcon } from './CategoryIcon';
import { useMarketplace } from './MarketplaceProvider';

function formatDistanceKmRo(km: number): string {
  if (km < 10) {
    const rounded = Math.round(km * 10) / 10;
    return `${rounded.toFixed(1).replace('.', ',')} km`;
  }
  return `${Math.round(km)} km`;
}

interface ListingCardProps {
  listing: Listing;
  layout?: 'grid' | 'list';
  distance?: number;
  distanceVariant?: 'local' | 'far';
}

export function ListingCard({
  listing,
  layout = 'grid',
  distance,
  distanceVariant = 'far',
}: ListingCardProps) {
  const { currency, isFavorite, toggleFavorite, getUserById, liveNewListingIds, liveExitingIds } =
    useMarketplace();
  const isLiveNew = liveNewListingIds.has(listing.id);
  const isLiveExiting = liveExitingIds.has(listing.id);
  const liveAnimClass = isLiveExiting
    ? 'zoona-card-exiting pointer-events-none'
    : isLiveNew
      ? 'zoona-card-entering'
      : '';
  const promoted = isListingPromoted(listing);
  const stockLabel =
    listing.status === 'active' && typeof listing.stock === 'number' && listing.stock > 0
      ? listing.stock === 1
        ? 'Ultima bucată'
        : `În stoc: ${listing.stock} buc.`
      : null;
  const boosted = isListingTopBadge(listing);
  const promoBadgeLabel = boosted ? 'Top' : 'Promovat';
  const fav = isFavorite(listing.id);
  const priceDisplay = getListingPriceDisplay(listing, currency);
  const isExchange = priceDisplay.kind === 'exchange';
  const isJob = listing.category_id === 'cat-munca';
  const category = getCategoryById(listing.category_id);
  const categoryUx = getCategoryUx(listing.category_id, listing.subcategorySlug);
  const seller = getUserById(listing.user_id);
  const hasRealImage =
    (listing.imagesCount ?? listing.images.length) > 0 || Boolean(listing.thumbnailUrl);
  const isBusinessListing =
    listing.sellerType === 'business' ||
    (!listing.sellerType && listing.seller_type === 'firma');
  const companyName = isBusinessListing
    ? listing.company_name ||
      listing.contact_name ||
      seller?.businessProfile?.companyName ||
      (typeof listing.attributes?.company_name === 'string' && listing.attributes.company_name) ||
      seller?.name ||
      'Firmă'
    : listing.contact_name || seller?.name || 'Vânzător';
  const companyLogo = isBusinessListing ? seller?.businessProfile?.logoUrl : undefined;
  const imageUrl =
    listing.thumbnailUrl ||
    listing.imageThumbs?.[0] ||
    listing.images[0]?.thumbUrl ||
    listing.images[0]?.url ||
    '';
  const href = `/anunt/${listing.slug}-${listing.id}`;

  const totalImagesCount = Math.max(
    listing.imagesCount ?? 0,
    listing.imageThumbs?.length ?? 0,
    listing.images.length
  );
  const dotsCount = Math.min(totalImagesCount, 5);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [extraPhotos, setExtraPhotos] = useState<string[] | null>(null);
  const loadingExtraRef = useRef(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipedRef = useRef(false);

  const localPhotos = Array.from(
    new Set(
      [
        imageUrl,
        ...(listing.imageThumbs || []),
        ...listing.images.map((img) => img.thumbUrl || img.url),
      ].filter((u): u is string => Boolean(u))
    )
  ).slice(0, 5);

  const availablePhotos = extraPhotos && extraPhotos.length > localPhotos.length ? extraPhotos : localPhotos;
  const displayedImageUrl = availablePhotos[activePhotoIdx] || imageUrl;

  const ensureExtraPhotos = () => {
    if (dotsCount < 2 || localPhotos.length >= dotsCount || extraPhotos !== null || loadingExtraRef.current) {
      return;
    }
    loadingExtraRef.current = true;
    void fetchFirestoreListingById(listing.id)
      .then((full) => {
        if (!full) return;
        const loaded = Array.from(
          new Set(
            [
              imageUrl,
              ...(full.imageThumbs || []),
              ...(full.images || []).map((img) => img.thumbUrl || img.url),
            ].filter((u): u is string => Boolean(u))
          )
        ).slice(0, 5);
        if (loaded.length > 0) setExtraPhotos(loaded);
      })
      .catch(() => {
        // ignore fetch error on card swipe
      })
      .finally(() => {
        loadingExtraRef.current = false;
      });
  };

  const stepPhoto = (delta: number) => {
    if (dotsCount < 2) return;
    ensureExtraPhotos();
    setActivePhotoIdx((prev) => (prev + delta + dotsCount) % dotsCount);
  };

  const handleFav = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleFavorite(listing.id);
  };

  if (layout === 'list') {
    return (
      <article
        className={`group relative flex cursor-pointer gap-3 overflow-hidden rounded-2xl border bg-[var(--surface)] p-2.5 transition hover:shadow-md sm:gap-4 sm:p-3 ${
          promoted ? 'boost-card-ring border-[var(--accent)]/60 ring-1 ring-[var(--accent)]/30' : 'border-[var(--border)]'
        } ${liveAnimClass}`}
      >
        <div
          className="relative h-28 w-28 shrink-0 overflow-hidden rounded-xl bg-[var(--surface-muted)] sm:h-[165px] sm:w-[220px]"
        >
          {isJob && !hasRealImage ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[var(--primary-soft)]/70 p-2 text-center">
              {companyLogo ? (
                <img
                  src={companyLogo}
                  alt={companyName}
                  className="h-12 w-12 rounded-xl border border-[var(--border)] bg-[var(--surface)] object-cover"
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--primary)] font-heading text-sm font-extrabold text-white">
                  {getInitials(companyName)}
                </span>
              )}
              <span className="line-clamp-1 text-[10px] font-bold text-[var(--primary)]">
                {companyName}
              </span>
            </div>
          ) : !hasRealImage ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[var(--primary-soft)]/50 p-2 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--surface)] text-[var(--primary)] shadow-sm">
                <CategoryIcon name={category?.icon || 'package'} className="h-5 w-5" />
              </span>
              <span className="line-clamp-1 text-[10px] font-semibold text-[var(--text-muted)]">
                {category?.name || 'Fără fotografii'}
              </span>
            </div>
          ) : (
            <img
              src={imageUrl}
              alt={listing.title}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
              loading="lazy"
              decoding="async"
            />
          )}
          {promoted && (
            <span className="absolute left-2 top-2 rounded-md bg-[var(--promo-bg)] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--promo-fg)] shadow-sm">
              {promoBadgeLabel}
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
          <div>
            <div className="flex items-start justify-between gap-2">
              <Link
                href={href}
                className="min-w-0 after:absolute after:inset-0 after:z-10 after:content-['']"
              >
                <h3 className="line-clamp-2 font-heading text-sm font-semibold leading-snug text-[var(--text)] transition group-hover:text-[var(--primary)] sm:text-base">
                  {listing.title}
                </h3>
              </Link>
              <button
                type="button"
                onClick={handleFav}
                aria-label={fav ? 'Scoate de la favorite' : 'Adaugă la favorite'}
                className="relative z-20 inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold text-[var(--text-subtle)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--danger)]"
              >
                <Heart
                  className={`h-4 w-4 ${fav ? 'fill-[var(--danger)] text-[var(--danger)]' : ''}`}
                />
                {listing.favorites_count >= 1 && (
                  <span className={`tabular-nums ${fav ? 'text-[var(--danger)]' : ''}`}>
                    {listing.favorites_count}
                  </span>
                )}
              </button>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {isExchange ? (
                <span className="inline-flex items-center gap-1.5 font-heading text-base font-extrabold text-[var(--text)] sm:text-lg">
                  <ArrowLeftRight className="h-3.5 w-3.5 text-[var(--primary)]" />
                  Schimb
                </span>
              ) : (
                <>
                  <span className="font-heading text-base font-extrabold text-[var(--text)] sm:text-lg">
                    {priceDisplay.primary}
                  </span>
                  {priceDisplay.secondary && (
                    <span className="text-xs text-[var(--text-subtle)]">{priceDisplay.secondary}</span>
                  )}
                </>
              )}
              {priceDisplay.acceptsExchange && priceDisplay.kind === 'priced' && (
                <span className="rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--primary)]">
                  Acceptă schimb
                </span>
              )}
              {!isExchange && listing.negotiable && priceDisplay.kind === 'priced' && (
                <span className="rounded-full bg-[var(--warning-bg)] px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
                  Negociabil
                </span>
              )}
              {listing.market_price_hint === 'pret_bun' && !isExchange && (
                <span className="rounded-full bg-[var(--success-bg)] px-2 py-0.5 text-[11px] font-semibold text-[#047857]">
                  Preț bun
                </span>
              )}
              {stockLabel && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  {stockLabel}
                </span>
              )}
            </div>
            {priceDisplay.subtext && (
              <p className="mt-1 line-clamp-1 text-[11px] text-[var(--text-muted)]">
                Schimb cu: <span className="font-medium text-[var(--text)]">{priceDisplay.subtext}</span>
              </p>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-[var(--primary)]" />
                {listing.city}
                {distance !== undefined && distance > 0 ? ` (${Math.round(distance)} km)` : ''}
              </span>
              {isBusinessListing && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--primary)]">
                  <Building2 className="h-3 w-3" />
                  Firmă
                </span>
              )}
              {categoryUx.showCourierOption && listing.ships_by_courier && (
                <span className="hidden items-center gap-1 text-[var(--text-subtle)] sm:inline-flex">
                  <Truck className="h-3 w-3" />
                  Și curier
                </span>
              )}
            </div>
            <span className="text-[var(--text-subtle)]">
              {formatRelativeTimeRo(listing.bumped_at)}
            </span>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      className={`group relative flex h-full cursor-pointer flex-col transition-transform duration-[240ms] ease-out motion-reduce:transition-none lg:hover:-translate-y-0.5 lg:motion-reduce:hover:translate-y-0 ${liveAnimClass}`}
    >
      <div
        onTouchStart={
          hasRealImage && dotsCount >= 2
            ? (e) => {
                const t = e.touches[0];
                if (t) {
                  touchStartRef.current = { x: t.clientX, y: t.clientY };
                  swipedRef.current = false;
                  ensureExtraPhotos();
                }
              }
            : undefined
        }
        onTouchMove={
          hasRealImage && dotsCount >= 2
            ? (e) => {
                const start = touchStartRef.current;
                const t = e.touches[0];
                if (!start || !t) return;
                const dx = t.clientX - start.x;
                const dy = t.clientY - start.y;
                if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) {
                  swipedRef.current = true;
                }
              }
            : undefined
        }
        onTouchEnd={
          hasRealImage && dotsCount >= 2
            ? (e) => {
                const start = touchStartRef.current;
                touchStartRef.current = null;
                const t = e.changedTouches[0];
                if (!start || !t) return;
                const dx = t.clientX - start.x;
                const dy = t.clientY - start.y;
                if (Math.abs(dx) > 25 && Math.abs(dx) > Math.abs(dy)) {
                  swipedRef.current = true;
                  stepPhoto(dx < 0 ? 1 : -1);
                  setTimeout(() => {
                    swipedRef.current = false;
                  }, 300);
                }
              }
            : undefined
        }
        onClickCapture={(e) => {
          if (swipedRef.current) {
            e.preventDefault();
            e.stopPropagation();
            swipedRef.current = false;
          }
        }}
        className={`relative aspect-[4/3] w-full overflow-hidden rounded-[16px] border bg-[var(--surface-muted)] ${
          hasRealImage && dotsCount >= 2 ? 'z-[15] touch-pan-y' : ''
        } ${
          promoted
            ? 'boost-card-ring border-[var(--accent)]/60 ring-1 ring-[var(--accent)]/30'
            : 'border-[var(--border)]'
        }`}
      >
        {isJob && !hasRealImage ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[var(--primary-soft)]/70 p-4 text-center">
            {companyLogo ? (
              <img
                src={companyLogo}
                alt={companyName}
                className="h-14 w-14 rounded-2xl border border-[var(--border)] bg-[var(--surface)] object-cover shadow-sm"
                loading="lazy"
                decoding="async"
              />
            ) : (
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary)] font-heading text-lg font-extrabold text-white shadow-sm">
                {getInitials(companyName)}
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--primary)] shadow-sm">
              <Building2 className="h-3 w-3" />
              <span className="max-w-[140px] truncate">{companyName}</span>
            </span>
          </div>
        ) : !hasRealImage ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[var(--primary-soft)]/50 p-4 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface)] text-[var(--primary)] shadow-sm">
              <CategoryIcon name={category?.icon || 'package'} className="h-6 w-6" />
            </span>
            <span className="line-clamp-1 rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)] shadow-sm">
              {category?.name || 'Fără fotografii'}
            </span>
          </div>
        ) : dotsCount >= 2 ? (
          <Link
            href={href}
            tabIndex={-1}
            aria-hidden="true"
            onClick={(e) => {
              if (swipedRef.current) {
                e.preventDefault();
                e.stopPropagation();
                swipedRef.current = false;
              }
            }}
            className="block h-full w-full"
          >
            <img
              src={displayedImageUrl}
              alt={listing.title}
              draggable={false}
              className="h-full w-full select-none object-cover transition-transform duration-[240ms] ease-out motion-reduce:transition-none group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
              loading="lazy"
              decoding="async"
            />
          </Link>
        ) : (
          <img
            src={displayedImageUrl}
            alt={listing.title}
            className="h-full w-full object-cover transition-transform duration-[240ms] ease-out motion-reduce:transition-none group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
            loading="lazy"
            decoding="async"
          />
        )}

        {hasRealImage && dotsCount >= 2 && (
          <>
            <button
              type="button"
              aria-label="Poză anterioară"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                stepPhoto(-1);
              }}
              className="absolute left-1.5 top-1/2 z-20 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white opacity-0 backdrop-blur-xs transition hover:bg-black/65 group-hover:opacity-100 lg:flex"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Poză următoare"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                stepPhoto(1);
              }}
              className="absolute right-1.5 top-1/2 z-20 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white opacity-0 backdrop-blur-xs transition hover:bg-black/65 group-hover:opacity-100 lg:flex"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-1.5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/30 px-1.5 py-0.5 backdrop-blur-xs"
            >
              {Array.from({ length: dotsCount }).map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1 rounded-full transition-all ${
                    idx === activePhotoIdx ? 'w-2.5 bg-white' : 'w-1 bg-white/60'
                  }`}
                />
              ))}
            </div>
          </>
        )}
        {promoted && (
          <span className="absolute left-2.5 top-2.5 rounded-md bg-[var(--promo-bg)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--promo-fg)] shadow-sm">
            {promoBadgeLabel}
          </span>
        )}
        {listing.is_accessory && (
          <span className="absolute bottom-2 left-2.5 rounded-md bg-[#0F172A]/75 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
            Accesoriu / Piesă
          </span>
        )}
        <button
          type="button"
          onClick={handleFav}
          aria-label={fav ? 'Scoate de la favorite' : 'Adaugă la favorite'}
          className="absolute right-1 top-1 z-20 flex min-h-[44px] min-w-[44px] items-center justify-center"
        >
          <span
            className={`flex h-[34px] items-center justify-center rounded-full bg-white/88 shadow-sm backdrop-blur-sm transition-transform duration-150 hover:scale-105 dark:bg-slate-900/75 ${
              fav ? 'text-[#EF4444]' : 'text-[var(--text-muted)] hover:text-[#EF4444]'
            } ${listing.favorites_count >= 1 ? 'gap-1 px-2.5' : 'w-[34px]'}`}
          >
            <Heart className={`h-4 w-4 ${fav ? 'fill-[#EF4444] text-[#EF4444]' : ''}`} />
            {listing.favorites_count >= 1 && (
              <span className={`text-[11px] font-bold tabular-nums ${fav ? 'text-[#EF4444]' : ''}`}>
                {listing.favorites_count}
              </span>
            )}
          </span>
        </button>
      </div>

      <div className="flex min-w-0 flex-1 flex-col px-[2px] pb-[2px] pt-[9px]">
        <Link
          href={href}
          className="block min-w-0 after:absolute after:inset-0 after:z-10 after:content-['']"
        >
          <h3 className="line-clamp-2 break-words font-heading text-[15px] font-semibold leading-snug text-[var(--text)] transition-colors group-hover:text-[var(--primary)]">
            {listing.title}
          </h3>
        </Link>

        <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5">
          {isExchange ? (
            <span className="inline-flex items-center gap-1.5 font-heading text-[17px] font-extrabold text-[var(--text)]">
              <ArrowLeftRight className="h-3.5 w-3.5 text-[var(--primary)]" />
              Schimb
            </span>
          ) : (
            <>
              <span className="font-heading text-[17px] font-extrabold text-[var(--text)]">
                {priceDisplay.primary}
              </span>
              {priceDisplay.secondary && (
                <span className="text-[0.78rem] text-[var(--text-subtle)]">
                  {priceDisplay.secondary}
                </span>
              )}
            </>
          )}
        </div>

        {stockLabel && (
          <div className="mt-1.5 flex">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              {stockLabel}
            </span>
          </div>
        )}

        {priceDisplay.subtext && (
          <p className="mt-1 line-clamp-1 text-[11px] text-[var(--text-muted)]">
            Schimb cu: <span className="font-medium text-[var(--text)]">{priceDisplay.subtext}</span>
          </p>
        )}

        {(isBusinessListing ||
          (priceDisplay.acceptsExchange && priceDisplay.kind === 'priced') ||
          (!isExchange && listing.negotiable && priceDisplay.kind === 'priced') ||
          (!isExchange && listing.market_price_hint === 'pret_bun')) && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {isBusinessListing && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--primary)]">
                <Building2 className="h-2.5 w-2.5" />
                Firmă
              </span>
            )}
            {priceDisplay.acceptsExchange && priceDisplay.kind === 'priced' && (
              <span className="rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--primary)]">
                Acceptă schimb
              </span>
            )}
            {!isExchange && listing.market_price_hint === 'pret_bun' && (
              <span className="rounded-full bg-[var(--success-bg)] px-2 py-0.5 text-[10px] font-semibold text-[#047857] dark:text-[#34D399]">
                Preț bun
              </span>
            )}
            {!isExchange && listing.negotiable && priceDisplay.kind === 'priced' && (
              <span className="rounded-full bg-[var(--warning-bg)] px-2 py-0.5 text-[10px] font-semibold text-[#B45309] dark:text-[#FCD34D]">
                Negociabil
              </span>
            )}
          </div>
        )}

        <div className="mt-auto flex flex-col gap-[3px] pt-2 text-xs text-[var(--text-muted)] min-[680px]:flex-row min-[680px]:items-center min-[680px]:justify-between min-[680px]:gap-2">
          {distance !== undefined && distance >= 0 && distanceVariant === 'local' ? (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-bold text-[#1D4ED8] dark:bg-[rgba(59,130,246,0.18)] dark:text-[#93C5FD]">
                {formatDistanceKmRo(distance)}
              </span>
              <span className="truncate font-medium text-[var(--text-muted)]">{listing.city}</span>
            </span>
          ) : (
            <span className="inline-flex min-w-0 items-center gap-1 text-[var(--text-muted)]">
              <MapPin className="h-3 w-3 shrink-0 text-[var(--primary)]" />
              <span className="truncate">
                {listing.city}
                {distance !== undefined && distance >= 0
                  ? ` · ${formatDistanceKmRo(distance)}`
                  : ''}
              </span>
            </span>
          )}
          <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
            {formatRelativeTimeRo(listing.bumped_at)}
          </span>
        </div>
      </div>
    </article>
  );
}
