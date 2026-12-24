'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  LocateFixed,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { CATEGORIES } from '@/lib/categories';
import { getEffectiveListingStatus } from '@/lib/listing-lifecycle';
import { distanceKm, findCityByNameOrSlug, RADIUS_OPTIONS } from '@/lib/locations';
import { detectSearchCategoryIntent } from '@/lib/search-intent';
import type { Listing } from '@/lib/types';
import { AdvancedSearchModal } from './AdvancedSearchModal';
import { CategoryIcon } from './CategoryIcon';
import { ListingCard } from './ListingCard';
import { useMarketplace } from './MarketplaceProvider';
import { SavedSearchStories } from './SavedSearchStories';
import { UnifiedLocationSearch } from './UnifiedLocationSearch';

const HOME_SEARCH_SESSION_KEY = 'zoona_home_search_draft';
const BATCH_SIZE = 12;
const MAX_AUTO_LOADS = 2; // 12 -> 24 -> 36

type HomeSortMode = 'aproape' | 'noi' | 'pret_asc';

function getProximityRing(dist: number | undefined): number {
  if (dist === undefined || Number.isNaN(dist)) return 4;
  if (dist <= 15) return 0;
  if (dist <= 50) return 1;
  if (dist <= 100) return 2;
  return 3;
}

export interface ActiveCityLink {
  catSlug: string;
  catName: string;
  citySlug: string;
  cityName: string;
  count: number;
}

export function HomeClient({
  initialListings,
  activeCityLinks,
}: {
  initialListings?: Listing[];
  activeCityLinks?: ActiveCityLink[];
} = {}) {
  const router = useRouter();
  const {
    listings: contextListings,
    listingsLoaded,
    hydrateInitialListings,
    selectedCity,
    setSelectedCity,
    gpsCity,
    gpsCoords,
    gpsLoading,
    requestGpsLocation,
    currency,
    largeText,
  } = useMarketplace();

  useEffect(() => {
    if (initialListings && initialListings.length > 0) {
      hydrateInitialListings(initialListings);
    }
  }, [initialListings, hydrateInitialListings]);

  const listings = contextListings.length > 0 ? contextListings : initialListings ?? [];
  const [query, setQuery] = useState('');
  const [countyChoice, setCountyChoice] = useState<string>('__gps__');
  const [cityChoice, setCityChoice] = useState<string>('');
  const [radius, setRadius] = useState('25');
  const [nearRadiusKm, setNearRadiusKm] = useState(25);
  const [userSortOverride, setUserSortOverride] = useState<HomeSortMode | null>(null);
  const searchSectionRef = useRef<HTMLElement | null>(null);
  const hydratedDraftRef = useRef(false);

  // Hybrid feed pagination state
  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE);
  const [autoLoadsDone, setAutoLoadsDone] = useState(0);
  const [autoSkeletonCount, setAutoSkeletonCount] = useState(0);
  const [loadingMoreServer, setLoadingMoreServer] = useState(false);
  const [serverCursor, setServerCursor] = useState<string | null>(() =>
    initialListings && initialListings.length >= 250
      ? initialListings[initialListings.length - 1].id
      : null
  );
  const [serverHasMore, setServerHasMore] = useState<boolean>(
    Boolean(initialListings && initialListings.length >= 250)
  );
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const autoLoadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isManualCounty =
    countyChoice !== '__gps__' && countyChoice !== 'Toată țara' && countyChoice !== '';

  // Restore typed search draft for the lifetime of the browser tab/page
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const raw = window.sessionStorage.getItem(HOME_SEARCH_SESSION_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            query?: string;
            countyChoice?: string;
            cityChoice?: string;
            radius?: string;
          };
          if (typeof parsed.query === 'string') setQuery(parsed.query);
          if (typeof parsed.countyChoice === 'string') setCountyChoice(parsed.countyChoice);
          if (typeof parsed.cityChoice === 'string') setCityChoice(parsed.cityChoice);
          if (typeof parsed.radius === 'string') setRadius(parsed.radius);
        }
      } catch {
        // Ignore storage errors
      } finally {
        hydratedDraftRef.current = true;
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydratedDraftRef.current) return;
    try {
      window.sessionStorage.setItem(
        HOME_SEARCH_SESSION_KEY,
        JSON.stringify({ query, countyChoice, cityChoice, radius })
      );
    } catch {
      // Ignore storage errors
    }
  }, [query, countyChoice, cityChoice, radius]);

  const [isAdvancedExpanded, setIsAdvancedExpanded] = useState(false);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('zoona:overlay-toggle', { detail: { open: isAdvancedExpanded } })
    );
  }, [isAdvancedExpanded]);

  // Collapse advanced filters when clicking/tapping outside the search section
  useEffect(() => {
    if (!isAdvancedExpanded) return;

    const handlePointerDownOutside = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest?.('[data-location-search-portal="true"]')) return;
      if (
        searchSectionRef.current &&
        !searchSectionRef.current.contains(event.target as Node)
      ) {
        setIsAdvancedExpanded(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsAdvancedExpanded(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDownOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDownOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAdvancedExpanded]);

  const resolvedCity =
    countyChoice === '__gps__'
      ? gpsCity || selectedCity
      : countyChoice === 'Toată țara'
      ? 'Toată țara'
      : cityChoice || '';

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (isManualCounty) {
      params.set('judet', countyChoice);
      if (cityChoice) {
        params.set('oras', cityChoice);
        setSelectedCity(cityChoice);
        if (radius && radius !== '-1') params.set('raza', radius);
      }
    } else if (resolvedCity && resolvedCity !== 'Toată țara') {
      params.set('oras', resolvedCity);
      if (radius && radius !== '-1') params.set('raza', radius);
    }

    const trimmed = query.trim();
    const intent = trimmed ? detectSearchCategoryIntent(trimmed) : null;
    if (intent?.mode === 'exact_category') {
      router.push(
        `/anunturi/${intent.categorySlug}${params.toString() ? `?${params.toString()}` : ''}`
      );
      return;
    }
    if (intent?.mode === 'auto_category') {
      params.set('q', trimmed);
      params.set('auto_cat', '1');
      router.push(`/anunturi/${intent.categorySlug}?${params.toString()}`);
      return;
    }

    if (trimmed) params.set('q', trimmed);
    router.push(`/anunturi${params.toString() ? `?${params.toString()}` : ''}`);
  };

  // User coordinates: explicit GPS coords if active for selectedCity, else city centroid
  const userCoords = useMemo<{ lat: number; lng: number } | null>(() => {
    if (selectedCity === 'Toată țara') return null;
    if (gpsCoords && gpsCity && gpsCity.toLowerCase() === selectedCity.toLowerCase()) {
      return gpsCoords;
    }
    const cityObj = findCityByNameOrSlug(selectedCity);
    return cityObj ? { lat: cityObj.lat, lng: cityObj.lng } : null;
  }, [selectedCity, gpsCoords, gpsCity]);

  const activeSort: HomeSortMode = useMemo(() => {
    if (userSortOverride) {
      if (userSortOverride === 'aproape' && !userCoords) return 'noi';
      return userSortOverride;
    }
    return userCoords ? 'aproape' : 'noi';
  }, [userSortOverride, userCoords]);

  // Unified active feed (excluding jobs) with distances & ring-based sorting
  const { sortedFeed, distances } = useMemo(() => {
    const active = listings.filter(
      (l) => l.category_id !== 'cat-munca' && getEffectiveListingStatus(l) === 'active'
    );

    const distMap: Record<string, number> = {};
    if (userCoords) {
      for (const item of active) {
        if (
          typeof item.lat === 'number' &&
          typeof item.lng === 'number' &&
          (item.lat !== 0 || item.lng !== 0)
        ) {
          distMap[item.id] = distanceKm(userCoords.lat, userCoords.lng, item.lat, item.lng);
        }
      }
    }

    const sorted = [...active].sort((a, b) => {
      if (activeSort === 'pret_asc') {
        const pa =
          a.priceType === 'on_request' || a.priceType === 'exchange' || a.price <= 0
            ? Number.MAX_SAFE_INTEGER
            : currency === 'EUR' && a.currency === 'RON'
            ? a.price / 5
            : currency === 'RON' && a.currency === 'EUR'
            ? a.price * 5
            : a.price;
        const pb =
          b.priceType === 'on_request' || b.priceType === 'exchange' || b.price <= 0
            ? Number.MAX_SAFE_INTEGER
            : currency === 'EUR' && b.currency === 'RON'
            ? b.price / 5
            : currency === 'RON' && b.currency === 'EUR'
            ? b.price * 5
            : b.price;
        if (pa !== pb) return pa - pb;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }

      if (activeSort === 'aproape' && userCoords) {
        const ringA = getProximityRing(distMap[a.id]);
        const ringB = getProximityRing(distMap[b.id]);
        if (ringA !== ringB) return ringA - ringB;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }

      // 'noi': newest first
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    return { sortedFeed: sorted, distances: distMap };
  }, [listings, userCoords, activeSort, currency]);

  const fetchNextServerBatch = useCallback(async () => {
    if (loadingMoreServer || !serverHasMore || !serverCursor) return false;
    setLoadingMoreServer(true);
    try {
      const sortParam = activeSort === 'pret_asc' ? 'price_asc' : 'newest';
      const params = new URLSearchParams({
        limit: String(BATCH_SIZE),
        cursor: serverCursor,
        sort: sortParam,
      });
      const res = await fetch(`/api/listings?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          listings?: Listing[];
          nextCursor?: string | null;
          hasMore?: boolean;
        };
        if (data.ok && Array.isArray(data.listings) && data.listings.length > 0) {
          hydrateInitialListings(data.listings);
          setServerCursor(data.nextCursor ?? null);
          setServerHasMore(Boolean(data.hasMore && data.nextCursor));
          return true;
        }
      }
      setServerHasMore(false);
      setServerCursor(null);
      return false;
    } catch {
      return false;
    } finally {
      setLoadingMoreServer(false);
    }
  }, [loadingMoreServer, serverHasMore, serverCursor, activeSort, hydrateInitialListings]);

  const hasMoreInMemory = visibleCount < sortedFeed.length;
  const hasMoreAvailable = hasMoreInMemory || (serverHasMore && Boolean(serverCursor));

  // Hybrid Auto-Load (first 2 batches: 12 -> 24 -> 36) via IntersectionObserver
  useEffect(() => {
    if (autoLoadsDone >= MAX_AUTO_LOADS || !hasMoreAvailable) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting) return;
        if (autoLoadTimerRef.current || loadingMoreServer) return;

        setAutoSkeletonCount(4);
        autoLoadTimerRef.current = setTimeout(async () => {
          autoLoadTimerRef.current = null;
          if (visibleCount >= sortedFeed.length && serverHasMore && serverCursor) {
            await fetchNextServerBatch();
          }
          setVisibleCount((prev) => prev + BATCH_SIZE);
          setAutoLoadsDone((prev) => prev + 1);
          setAutoSkeletonCount(0);
        }, 220);
      },
      { rootMargin: '320px 0px' }
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [
    autoLoadsDone,
    hasMoreAvailable,
    visibleCount,
    sortedFeed.length,
    serverHasMore,
    serverCursor,
    loadingMoreServer,
    fetchNextServerBatch,
  ]);

  useEffect(() => {
    return () => {
      if (autoLoadTimerRef.current) clearTimeout(autoLoadTimerRef.current);
    };
  }, []);

  const handleLoadMoreManual = async () => {
    if (loadingMoreServer || !hasMoreAvailable) return;
    if (visibleCount >= sortedFeed.length && serverHasMore && serverCursor) {
      await fetchNextServerBatch();
    }
    setVisibleCount((prev) => prev + BATCH_SIZE);
  };

  const showLoadMoreUi = autoLoadsDone >= MAX_AUTO_LOADS && hasMoreAvailable;
  const visibleItems = useMemo(
    () => sortedFeed.slice(0, visibleCount),
    [sortedFeed, visibleCount]
  );

  // Split visibleItems into local radius vs "Mai departe în România" when a local radius is active
  const hasActiveLocalRadius =
    selectedCity !== 'Toată țara' && userCoords !== null && nearRadiusKm >= 0;

  const { localItems, beyondItems } = useMemo(() => {
    if (!hasActiveLocalRadius || activeSort !== 'aproape') {
      return { localItems: visibleItems, beyondItems: [] as Listing[] };
    }
    const local: Listing[] = [];
    const beyond: Listing[] = [];
    const threshold = nearRadiusKm === 0 ? 5 : nearRadiusKm;
    for (const item of visibleItems) {
      const d = distances[item.id];
      if (d !== undefined && d <= threshold) {
        local.push(item);
      } else {
        beyond.push(item);
      }
    }
    return { localItems: local, beyondItems: beyond };
  }, [hasActiveLocalRadius, activeSort, visibleItems, distances, nearRadiusKm]);

  const remainingInMemory = Math.max(0, sortedFeed.length - visibleItems.length);
  const nextBatchCount =
    remainingInMemory > 0 ? Math.min(BATCH_SIZE, remainingInMemory) : BATCH_SIZE;

  // Mosaic thumbnails for Desktop Varianta C ("Card-simulare Zoona")
  const mosaicThumbs = useMemo(() => {
    const pool = sortedFeed
      .slice(visibleItems.length, visibleItems.length + 8)
      .concat(sortedFeed.slice(0, 8));
    const urls: string[] = [];
    for (const l of pool) {
      const thumb = l.thumbnailUrl || l.imageThumbs?.[0] || l.images?.[0]?.thumbUrl || l.images?.[0]?.url;
      if (thumb && !urls.includes(thumb)) {
        urls.push(thumb);
      }
      if (urls.length >= 4) break;
    }
    return urls;
  }, [sortedFeed, visibleItems.length]);

  const categoryTintClass = (slug: string) => {
    switch (slug) {
      case 'auto-moto':
        return 'bg-[#DBEAFE] text-[#1D4ED8] dark:bg-[rgba(59,130,246,0.22)] dark:text-[#93C5FD]';
      case 'imobiliare':
        return 'bg-[#D1FAE5] text-[#047857] dark:bg-[rgba(16,185,129,0.22)] dark:text-[#6EE7B7]';
      case 'electronice-telefoane':
        return 'bg-[#EDE9FE] text-[#6D28D9] dark:bg-[rgba(139,92,246,0.22)] dark:text-[#C4B5FD]';
      case 'casa-gradina':
        return 'bg-[#FEF3C7] text-[#B45309] dark:bg-[rgba(245,158,11,0.22)] dark:text-[#FCD34D]';
      case 'locuri-de-munca':
        return 'bg-[#E0F2FE] text-[#0369A1] dark:bg-[rgba(14,165,233,0.22)] dark:text-[#7DD3FC]';
      case 'moda-frumusete':
        return 'bg-[#FCE7F3] text-[#BE185D] dark:bg-[rgba(236,72,153,0.22)] dark:text-[#F9A8D4]';
      case 'piese-accesorii':
        return 'bg-[#E2E8F0] text-[#334155] dark:bg-[rgba(148,163,184,0.22)] dark:text-[#CBD5E1]';
      case 'mama-copil':
        return 'bg-[#FFE4E6] text-[#BE123C] dark:bg-[rgba(244,63,94,0.22)] dark:text-[#FDA4AF]';
      case 'sport-timp-liber':
        return 'bg-[#CCFBF1] text-[#0F766E] dark:bg-[rgba(20,184,166,0.22)] dark:text-[#5EEAD4]';
      case 'servicii':
        return 'bg-[#E0E7FF] text-[#4338CA] dark:bg-[rgba(99,102,241,0.22)] dark:text-[#A5B4FC]';
      case 'animale':
        return 'bg-[#FFEDD5] text-[#C2410C] dark:bg-[rgba(249,115,22,0.22)] dark:text-[#FDBA74]';
      case 'agro-industrie':
        return 'bg-[#ECFCCB] text-[#4D7C0F] dark:bg-[rgba(132,204,22,0.22)] dark:text-[#BEF264]';
      default:
        return 'bg-[#E2E8F0] text-[#334155] dark:bg-[rgba(148,163,184,0.22)] dark:text-[#CBD5E1]';
    }
  };

  // Active jobs in user's zone (for "Joburi noi în zona ta" banner)
  const jobsBannerInfo = useMemo(() => {
    const activeJobs = listings.filter(
      (l) => l.category_id === 'cat-munca' && getEffectiveListingStatus(l) === 'active'
    );
    if (activeJobs.length === 0) return { count: 0, zoneCity: '' };

    const zoneCity = selectedCity !== 'Toată țara' ? selectedCity : gpsCity || '';
    if (!zoneCity) {
      return { count: activeJobs.length, zoneCity: '' };
    }
    const center = findCityByNameOrSlug(zoneCity);
    const localCount = activeJobs.filter((j) => {
      if (center && j.lat && j.lng) {
        return distanceKm(center.lat, center.lng, j.lat, j.lng) <= 50;
      }
      return j.city.toLowerCase() === zoneCity.toLowerCase();
    }).length;
    return { count: localCount, zoneCity };
  }, [listings, selectedCity, gpsCity]);

  const isGpsActive = Boolean(
    gpsCoords && gpsCity && gpsCity.toLowerCase() === selectedCity.toLowerCase()
  );

  const handleRequestGpsPill = async () => {
    const detected = await requestGpsLocation(false);
    if (detected) {
      setCountyChoice('__gps__');
      setCityChoice('');
      setUserSortOverride('aproape');
    }
  };

  const renderDesktopLoadMoreCard = () => (
    <button
      type="button"
      onClick={handleLoadMoreManual}
      disabled={loadingMoreServer}
      className="group hidden h-full min-h-[280px] flex-col overflow-hidden rounded-[18px] border border-[var(--border)] bg-[var(--surface)] text-left shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-[#2563EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] disabled:cursor-wait disabled:opacity-80 motion-reduce:transition-none motion-reduce:hover:translate-y-0 min-[680px]:flex"
    >
      {/* Top 4:3 Mosaic */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--surface-muted)]">
        <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-0.5 opacity-60 blur-[1px]">
          {Array.from({ length: 4 }).map((_, i) => {
            const thumb = mosaicThumbs[i];
            return thumb ? (
              <img
                key={i}
                src={thumb}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            ) : (
              <div
                key={i}
                className="h-full w-full bg-gradient-to-br from-[#DBEAFE] to-[#EFF6FF] dark:from-[#1E293B] dark:to-[#0F172A]"
              />
            );
          })}
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-white/90 via-white/55 to-white/40 backdrop-blur-[1px] dark:from-[#111827]/90 dark:via-[#111827]/55 dark:to-[#111827]/40" />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-3 text-center">
          <span className="rounded-full border border-[var(--border)] bg-[var(--surface)]/90 px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--text)] shadow-xs">
            zoona.ro
          </span>
          <span className="rounded-full bg-[#2563EB] px-3 py-1 text-xs font-extrabold text-white shadow-sm">
            +{nextBatchCount} anunțuri
          </span>
        </div>
      </div>

      {/* Bottom Copy + CTA */}
      <div className="flex flex-1 flex-col justify-between p-3.5">
        <div>
          <p className="font-heading text-base font-extrabold text-[var(--text)]">
            Afișează mai multe
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {remainingInMemory > 0
              ? `Mai sunt ${remainingInMemory} anunțuri în zonă`
              : 'Descoperă mai multe anunțuri'}
          </p>
        </div>

        <span className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition group-hover:bg-[#1D4ED8]">
          <span>{loadingMoreServer ? 'Se încarcă…' : 'Încarcă următorul lot'}</span>
          {!loadingMoreServer && (
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-[3px] motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" />
          )}
        </span>
      </div>
    </button>
  );

  const renderMobileRadarBanner = () => (
    <button
      type="button"
      onClick={handleLoadMoreManual}
      disabled={loadingMoreServer}
      className="col-span-2 flex min-h-[92px] w-full items-center justify-between gap-3 overflow-hidden rounded-[18px] border border-[var(--border)] bg-[var(--surface)] bg-gradient-to-r from-[var(--surface)] via-[var(--surface)] to-[#EFF6FF]/60 p-3.5 text-left shadow-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] disabled:cursor-wait disabled:opacity-80 dark:to-[#1E293B]/60 min-[680px]:hidden"
    >
      {/* Left: 3 concentric SVG radar rings */}
      <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
        <svg
          viewBox="0 0 64 64"
          className="h-14 w-14 text-[#2563EB] dark:text-[#60A5FA]"
          aria-hidden="true"
        >
          <circle cx="32" cy="32" r="29" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.18" />
          <circle cx="32" cy="32" r="21" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.26" />
          <circle cx="32" cy="32" r="13" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.35" />
        </svg>
        <span className="absolute flex h-7 w-7 items-center justify-center rounded-full bg-[#2563EB] text-white shadow-xs">
          <MapPin className="h-3.5 w-3.5" />
        </span>
      </div>

      {/* Center: Title & subtext */}
      <div className="min-w-0 flex-1">
        <p className="font-heading text-sm font-extrabold text-[var(--text)]">
          Descoperă mai departe
        </p>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          {remainingInMemory > 0
            ? `Încă ${remainingInMemory} anunțuri aproape de tine`
            : 'Mai multe anunțuri în zonă'}
        </p>
      </div>

      {/* Right: CTA */}
      <span className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-bold text-white shadow-xs">
        {loadingMoreServer ? 'Se încarcă…' : `Afișează +${nextBatchCount}`}
      </span>
    </button>
  );

  return (
    <div className="mx-auto max-w-7xl px-3 pb-6 pt-3 sm:px-6 sm:pt-4">
      <h1 className="sr-only">Găsește aproape de tine, pe Zoona</h1>

      {/* Compact Instant Search Band */}
      <section ref={searchSectionRef} className="relative">
        <p className="mb-2.5 hidden flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs font-medium text-[var(--text-muted)] lg:flex">
          <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 font-semibold text-[#047857] dark:bg-[rgba(16,185,129,0.16)] dark:text-[#34D399]">
            Predare personală
          </span>
          <span aria-hidden="true">·</span>
          <span>100% gratuit</span>
          <span aria-hidden="true">·</span>
          <span>Publici în sub 60 sec</span>
          <span aria-hidden="true">·</span>
          <span>Fără comisioane</span>
        </p>

        <form onSubmit={handleSearch} className="mx-auto max-w-[980px]">
          <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-sm transition focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[var(--primary)]/20 lg:rounded-[18px]">
            <div className="flex items-center gap-1.5 lg:grid lg:grid-cols-[1.5fr_1fr_136px_auto] lg:gap-0">
              <div className="relative flex min-w-0 flex-1 items-center lg:pr-2">
                <Search className="pointer-events-none absolute left-3 h-4 w-4 shrink-0 text-[var(--text-subtle)]" />
                <input
                  type="text"
                  id="home-search-input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Ce cauți azi? iPhone, mașină..."
                  className="min-h-[42px] w-full min-w-0 rounded-xl bg-transparent pl-9 pr-2 text-base text-[var(--text)] placeholder:text-[var(--text-subtle)] focus:outline-none lg:min-h-[44px]"
                />
              </div>

              <div className="hidden lg:flex lg:min-w-0 lg:items-center lg:border-l lg:border-[var(--border)] lg:px-2">
                <UnifiedLocationSearch
                  id="home-location-search-desktop"
                  value={
                    countyChoice === '__gps__'
                      ? gpsCity || selectedCity
                      : countyChoice === 'Toată țara'
                      ? 'Toată țara'
                      : cityChoice
                  }
                  county={isManualCounty ? countyChoice : ''}
                  placeholder="Localitate..."
                  ariaLabel="Caută oraș, comună sau sat"
                  showGpsButton
                  gpsLoading={gpsLoading}
                  gpsCity={gpsCity}
                  onUseGps={async () => {
                    setCountyChoice('__gps__');
                    setCityChoice('');
                    if (radius === '-1') setRadius('25');
                    await requestGpsLocation(false);
                  }}
                  onSelect={(item) => {
                    setCountyChoice(item.county);
                    setCityChoice(item.name);
                    if (radius === '-1') setRadius('25');
                  }}
                  onClearToCountry={() => {
                    setCountyChoice('Toată țara');
                    setCityChoice('');
                    setRadius('-1');
                  }}
                  inputClassName="min-h-[44px] border-0 bg-transparent text-base shadow-none focus:ring-0"
                />
              </div>

              <div className="hidden lg:flex lg:items-center lg:border-l lg:border-[var(--border)] lg:px-2">
                <select
                  id="home-radius-select-desktop"
                  value={radius}
                  onChange={(e) => setRadius(e.target.value)}
                  disabled={countyChoice === 'Toată țara' || (isManualCounty && !cityChoice)}
                  aria-label="Rază kilometri"
                  className="min-h-[44px] w-full min-w-0 cursor-pointer rounded-xl bg-transparent px-1.5 py-2 text-sm font-semibold text-[var(--text)] focus:outline-none disabled:opacity-50"
                >
                  {RADIUS_OPTIONS.map((r) => (
                    <option key={r.value} value={String(r.value)}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                id="home-search-submit"
                className="flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-[#1D4ED8] lg:px-6 lg:text-base"
              >
                <Search className="h-4 w-4 shrink-0" />
                <span>Caută</span>
              </button>
            </div>
          </div>

          <div className="mt-2 flex items-center gap-2 lg:hidden">
            <div className="min-w-0 flex-1">
              <UnifiedLocationSearch
                id="home-location-search"
                value={
                  countyChoice === '__gps__'
                    ? gpsCity || selectedCity
                    : countyChoice === 'Toată țara'
                    ? 'Toată țara'
                    : cityChoice
                }
                county={isManualCounty ? countyChoice : ''}
                placeholder="Localitate..."
                ariaLabel="Caută oraș, comună sau sat"
                showGpsButton
                gpsLoading={gpsLoading}
                gpsCity={gpsCity}
                onUseGps={async () => {
                  setCountyChoice('__gps__');
                  setCityChoice('');
                  if (radius === '-1') setRadius('25');
                  await requestGpsLocation(false);
                }}
                onSelect={(item) => {
                  setCountyChoice(item.county);
                  setCityChoice(item.name);
                  if (radius === '-1') setRadius('25');
                }}
                onClearToCountry={() => {
                  setCountyChoice('Toată țara');
                  setCityChoice('');
                  setRadius('-1');
                }}
                inputClassName="min-h-[44px] text-base"
              />
            </div>

            <select
              id="home-radius-select"
              value={radius}
              onChange={(e) => setRadius(e.target.value)}
              disabled={countyChoice === 'Toată țara' || (isManualCounty && !cityChoice)}
              aria-label="Rază kilometri"
              className="min-h-[44px] min-w-[104px] shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-sm font-semibold text-[var(--text)] disabled:opacity-50"
            >
              {RADIUS_OPTIONS.map((r) => (
                <option key={r.value} value={String(r.value)}>
                  {r.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              id="home-advanced-search-btn-mobile"
              aria-label="Filtre avansate"
              aria-expanded={isAdvancedExpanded}
              onClick={() => setIsAdvancedExpanded((prev) => !prev)}
              className={`flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border transition ${
                isAdvancedExpanded
                  ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--primary)]'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4 text-[var(--primary)]" />
            </button>
          </div>

          <p className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-[var(--text-muted)] lg:hidden">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3 text-[#047857] dark:text-[#34D399]" />
              100% gratuit
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3 text-[#047857] dark:text-[#34D399]" />
              Predare personală
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3 text-[#047857] dark:text-[#34D399]" />
              Sub 60 sec
            </span>
          </p>

          <div className="mt-2.5 hidden items-center justify-between gap-2 lg:flex">
            <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto text-xs">
              <span className="shrink-0 font-semibold text-[var(--text-muted)]">
                Căutări rapide:
              </span>
              {[
                { label: 'iphone 14', href: '/anunturi?q=iphone+14' },
                { label: 'masina constanta', href: '/anunturi?q=volkswagen&oras=Constanța&raza=100' },
                { label: 'apartament 2 camere', href: '/anunturi/imobiliare' },
                { label: 'bicicleta mtb', href: '/anunturi/sport-timp-liber' },
                { label: 'macbook', href: '/anunturi?q=macbook' },
              ].map((chip) => (
                <Link
                  key={chip.label}
                  href={chip.href}
                  className="inline-flex h-8 shrink-0 items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 font-medium text-[var(--text-muted)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
                >
                  {chip.label}
                </Link>
              ))}
            </div>

            <button
              type="button"
              id="home-advanced-search-btn"
              aria-expanded={isAdvancedExpanded}
              onClick={() => setIsAdvancedExpanded((prev) => !prev)}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition ${
                isAdvancedExpanded
                  ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--primary)] hover:text-[var(--primary)]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--primary)]" />
              <span>Filtre avansate</span>
            </button>
          </div>
        </form>

        <AdvancedSearchModal
          inline
          open={isAdvancedExpanded}
          externalQuery={query}
          onClose={() => setIsAdvancedExpanded(false)}
        />
      </section>

      <SavedSearchStories />

      {/* 12 Circular Categories */}
      <section className="mt-5 lg:mt-6">
        <div
          id="home-categories-grid"
          className={
            largeText
              ? 'grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6 lg:gap-x-3 lg:gap-y-1'
              : 'no-scrollbar -mx-1 grid snap-x snap-proximity auto-cols-[minmax(78px,23.5%)] grid-flow-col grid-rows-2 gap-x-1.5 gap-y-2 overflow-x-auto px-1 pb-1 lg:mx-0 lg:grid-flow-row lg:grid-cols-6 lg:grid-rows-none lg:gap-x-3 lg:gap-y-1 lg:overflow-visible lg:px-0 lg:pb-0'
          }
        >
          {CATEGORIES.map((cat) => (
            <Link
              key={cat.id}
              href={`/anunturi/${cat.slug}`}
              className={`group flex snap-start flex-col items-center justify-start rounded-2xl text-center transition duration-200 motion-reduce:transition-none lg:hover:-translate-y-0.5 lg:hover:bg-[var(--surface)] lg:hover:shadow-xs lg:motion-reduce:hover:translate-y-0 ${
                largeText ? 'gap-2 px-2 py-2.5' : 'gap-1.5 px-1.5 py-2'
              }`}
            >
              <span
                className={`flex shrink-0 items-center justify-center rounded-full transition-transform duration-200 motion-reduce:transition-none group-hover:scale-[1.06] motion-reduce:group-hover:scale-100 ${categoryTintClass(
                  cat.slug
                )} ${largeText ? 'h-12 w-12 lg:h-[54px] lg:w-[54px]' : 'h-11 w-11 lg:h-[50px] lg:w-[50px]'}`}
              >
                <CategoryIcon
                  name={cat.icon}
                  className={largeText ? 'h-6 w-6' : 'h-[22px] w-[22px] lg:h-6 lg:w-6'}
                />
              </span>
              <span
                className={`line-clamp-2 text-[var(--text)] ${
                  largeText
                    ? 'text-xs font-bold leading-snug'
                    : 'text-[11px] font-semibold leading-tight lg:text-xs'
                }`}
              >
                {cat.name}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Banner Joburi noi în zona ta */}
      {jobsBannerInfo.count > 0 && (
        <section className="mt-4">
          <Link
            href={`/anunturi?categorie=locuri-de-munca${
              jobsBannerInfo.zoneCity
                ? `&oras=${encodeURIComponent(jobsBannerInfo.zoneCity)}&raza=50`
                : ''
            }`}
            className="group flex items-center justify-between gap-3 rounded-2xl border border-[var(--primary)]/25 bg-[var(--primary-soft)] px-4 py-2.5 transition hover:border-[var(--primary)] hover:shadow-sm sm:px-5"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-xs">
                <Briefcase className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="font-heading text-sm font-extrabold text-[var(--text)]">
                  Joburi noi în zona ta
                  {jobsBannerInfo.zoneCity ? ` (${jobsBannerInfo.zoneCity})` : ''}
                </p>
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  {jobsBannerInfo.count}{' '}
                  {jobsBannerInfo.count === 1 ? 'loc de muncă activ' : 'locuri de muncă active'} —
                  Click aici să le vezi
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--primary)] transition group-hover:translate-x-0.5" />
          </Link>
        </section>
      )}

      {/* Unified Hybrid Continuous Feed */}
      <section className="mt-5 lg:mt-6" aria-labelledby="home-feed-heading">
        {/* Feed Header + GPS Pill + Sort Pills */}
        <div className="mb-3.5 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2
              id="home-feed-heading"
              className="font-heading text-lg font-extrabold text-[var(--text)] sm:text-xl"
            >
              {selectedCity !== 'Toată țara' ? (
                <>
                  Aproape de tine · <span className="text-[var(--primary)]">{selectedCity}</span>
                </>
              ) : (
                <>
                  Anunțuri în <span className="text-[var(--primary)]">Toată țara</span>
                </>
              )}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {activeSort === 'aproape' && userCoords
                ? 'Ordonat după distanță + prospețime'
                : 'Predare personală, cu probă pe loc'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Explicit GPS Pill (never auto-triggered on mount) */}
            <button
              type="button"
              onClick={handleRequestGpsPill}
              disabled={gpsLoading}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                isGpsActive
                  ? 'border-[#047857]/30 bg-[#ECFDF5] text-[#047857] dark:border-[#34D399]/30 dark:bg-[rgba(16,185,129,0.16)] dark:text-[#34D399]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[#2563EB] hover:text-[#2563EB]'
              }`}
            >
              {isGpsActive ? (
                <LocateFixed className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
              )}
              <span>
                {gpsLoading
                  ? 'Se localizează…'
                  : isGpsActive
                  ? `Locație GPS activă · ${gpsCity}`
                  : 'Folosește locația mea'}
              </span>
            </button>

            {/* Sort Pills (role="tablist") */}
            <div
              role="tablist"
              aria-label="Sortare anunțuri"
              className="no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto"
            >
              {(
                [
                  { id: 'aproape', label: 'Aproape de tine' },
                  { id: 'noi', label: 'Cele mai noi' },
                  { id: 'pret_asc', label: 'Preț crescător' },
                ] as { id: HomeSortMode; label: string }[]
              ).map((pill) => {
                const selected = activeSort === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={async () => {
                      if (pill.id === 'aproape' && !userCoords) {
                        await handleRequestGpsPill();
                        return;
                      }
                      setUserSortOverride(pill.id);
                    }}
                    className={`min-h-[40px] shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                      selected
                        ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-xs'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[#2563EB] hover:text-[var(--text)]'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Feed Grid / States */}
        {!listingsLoaded && sortedFeed.length === 0 ? (
          <div className="grid grid-cols-2 gap-x-[10px] gap-y-4 min-[680px]:grid-cols-3 min-[680px]:gap-x-3.5 lg:grid-cols-4 lg:gap-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-[18px] border border-[var(--border)] bg-[var(--surface)]"
              >
                <div className="aspect-[4/3] w-full animate-pulse bg-[var(--surface-muted)] motion-reduce:animate-none" />
                <div className="space-y-2 p-3">
                  <div className="h-4 w-3/4 animate-pulse rounded bg-[var(--surface-muted)] motion-reduce:animate-none" />
                  <div className="h-4 w-1/2 animate-pulse rounded bg-[var(--surface-muted)] motion-reduce:animate-none" />
                  <div className="h-3 w-2/3 animate-pulse rounded bg-[var(--surface-muted)] motion-reduce:animate-none" />
                </div>
              </div>
            ))}
          </div>
        ) : sortedFeed.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <p className="font-heading text-base font-bold text-[var(--text)]">
              Încă nu au fost adăugate anunțuri
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Publică în mai puțin de un minut, 100% gratuit și fără comisioane.
            </p>
            <Link
              href="/publica"
              className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#2563EB] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#1D4ED8]"
            >
              Publică primul anunț gratuit
            </Link>
          </div>
        ) : (
          <>
            {/* Local / Primary Grid */}
            {localItems.length > 0 && (
              <div className="grid grid-cols-2 gap-x-[10px] gap-y-4 min-[680px]:grid-cols-3 min-[680px]:gap-x-3.5 lg:grid-cols-4 lg:gap-4">
                {localItems.map((item) => (
                  <ListingCard
                    key={item.id}
                    listing={item}
                    distance={distances[item.id]}
                    distanceVariant={hasActiveLocalRadius && activeSort === 'aproape' ? 'local' : 'far'}
                  />
                ))}

                {/* If there are NO beyondItems, place Load More / Auto Skeleton inside this grid */}
                {beyondItems.length === 0 &&
                  autoSkeletonCount > 0 &&
                  Array.from({ length: autoSkeletonCount }).map((_, idx) => (
                    <div
                      key={`skel-${idx}`}
                      className="overflow-hidden rounded-[18px] border border-[var(--border)] bg-[var(--surface)]"
                    >
                      <div className="aspect-[4/3] w-full animate-pulse bg-[var(--surface-muted)] motion-reduce:animate-none" />
                      <div className="space-y-2 p-3">
                        <div className="h-4 w-3/4 animate-pulse rounded bg-[var(--surface-muted)] motion-reduce:animate-none" />
                        <div className="h-4 w-1/2 animate-pulse rounded bg-[var(--surface-muted)] motion-reduce:animate-none" />
                      </div>
                    </div>
                  ))}

                {beyondItems.length === 0 && showLoadMoreUi && (
                  <>
                    {renderDesktopLoadMoreCard()}
                    {renderMobileRadarBanner()}
                  </>
                )}
              </div>
            )}

            {/* Calm transition when local radius listings end */}
            {hasActiveLocalRadius && activeSort === 'aproape' && beyondItems.length > 0 && (
              <div className="mt-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                    <span className="font-heading text-sm font-bold text-[var(--text)]">
                      Mai departe în România
                    </span>
                  </div>
                  {nearRadiusKm < 50 && (
                    <button
                      type="button"
                      onClick={() => setNearRadiusKm(50)}
                      className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-1.5 text-xs font-bold text-[var(--text)] transition hover:border-[#2563EB] hover:text-[#2563EB]"
                    >
                      Mărește la +50 km
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-x-[10px] gap-y-4 min-[680px]:grid-cols-3 min-[680px]:gap-x-3.5 lg:grid-cols-4 lg:gap-4">
                  {beyondItems.map((item) => (
                    <ListingCard
                      key={item.id}
                      listing={item}
                      distance={distances[item.id]}
                      distanceVariant="far"
                    />
                  ))}

                  {autoSkeletonCount > 0 &&
                    Array.from({ length: autoSkeletonCount }).map((_, idx) => (
                      <div
                        key={`skel-b-${idx}`}
                        className="overflow-hidden rounded-[18px] border border-[var(--border)] bg-[var(--surface)]"
                      >
                        <div className="aspect-[4/3] w-full animate-pulse bg-[var(--surface-muted)] motion-reduce:animate-none" />
                        <div className="space-y-2 p-3">
                          <div className="h-4 w-3/4 animate-pulse rounded bg-[var(--surface-muted)] motion-reduce:animate-none" />
                          <div className="h-4 w-1/2 animate-pulse rounded bg-[var(--surface-muted)] motion-reduce:animate-none" />
                        </div>
                      </div>
                    ))}

                  {showLoadMoreUi && (
                    <>
                      {renderDesktopLoadMoreCard()}
                      {renderMobileRadarBanner()}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* IntersectionObserver Sentinel for the first 2 auto-loads */}
            {autoLoadsDone < MAX_AUTO_LOADS && hasMoreAvailable && (
              <div ref={sentinelRef} className="h-6 w-full" aria-hidden="true" />
            )}

            {/* End-of-feed discreet invite card */}
            {!hasMoreAvailable && (
              <div className="mt-7 flex flex-col items-start justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--primary-soft)] px-4 py-4 sm:flex-row sm:items-center sm:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--surface)] text-[var(--accent)] shadow-xs">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <p className="font-heading text-sm font-bold text-[var(--text)]">
                    Ai văzut toate anunțurile din zonă — Publică tu următorul gratuit
                  </p>
                </div>
                <Link
                  href="/publica"
                  className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center rounded-xl bg-[#2563EB] px-4 py-2 text-center text-xs font-bold text-white shadow-xs transition hover:bg-[#1D4ED8] sm:w-auto sm:text-sm"
                >
                  + Publică gratuit
                </Link>
              </div>
            )}
          </>
        )}
      </section>

      {activeCityLinks && activeCityLinks.length > 0 && (
        <section
          aria-label="Anunțuri active după oraș"
          className="mt-8 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
        >
          <h2 className="font-heading text-sm font-extrabold text-[var(--text)]">
            Anunțuri active după oraș
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {activeCityLinks.map((item) => (
              <Link
                key={`${item.catSlug}-${item.citySlug}`}
                href={`/anunturi/${item.catSlug}/${item.citySlug}`}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-medium text-[var(--text)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
              >
                <span>
                  {item.catName} în {item.cityName}
                </span>
                <span className="text-[11px] font-bold text-[var(--text-muted)]">
                  ({item.count})
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
