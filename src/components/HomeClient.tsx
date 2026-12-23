'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { CATEGORIES } from '@/lib/categories';
import { distanceKm, findCityByNameOrSlug, RADIUS_OPTIONS } from '@/lib/locations';
import { filterAndSortListings, isListingPromoted } from '@/lib/search';
import {
  getEffectiveListingStatus,
  isListingHomepagePromoted,
} from '@/lib/listing-lifecycle';
import { AdvancedSearchModal } from './AdvancedSearchModal';
import { CategoryIcon } from './CategoryIcon';
import { ListingCard } from './ListingCard';
import { UnifiedLocationSearch } from './UnifiedLocationSearch';
import { useMarketplace } from './MarketplaceProvider';
import { SavedSearchStories } from './SavedSearchStories';
import { detectSearchCategoryIntent } from '@/lib/search-intent';
import type { Listing } from '@/lib/types';

const HOME_SEARCH_SESSION_KEY = 'zoona_home_search_draft';

export function HomeClient({ initialListings }: { initialListings?: Listing[] } = {}) {
  const router = useRouter();
  const {
    listings: contextListings,
    listingsLoaded,
    hydrateInitialListings,
    selectedCity,
    setSelectedCity,
    gpsCity,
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
  const searchSectionRef = useRef<HTMLElement | null>(null);
  const hydratedDraftRef = useRef(false);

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

  // Near you (strictly within nearRadiusKm around selectedCity, or country-wide when nearRadiusKm === -1)
  const effectiveNearCity = nearRadiusKm === -1 ? 'Toată țara' : selectedCity;

  const nearYou = useMemo(() => {
    const exact = filterAndSortListings(listings, {
      city: effectiveNearCity,
      radiusKm: nearRadiusKm,
      sort: nearRadiusKm === -1 || effectiveNearCity === 'Toată țara' ? 'noi' : 'aproape',
      currency,
    });
    return {
      items: exact.items.slice(0, 8),
      distances: exact.distances,
    };
  }, [listings, effectiveNearCity, nearRadiusKm, currency]);

  // Separate "Anunțuri de mai departe" when fewer than 4 local listings exist
  const fartherListings = useMemo(() => {
    if (nearRadiusKm === -1 || selectedCity === 'Toată țara' || nearYou.items.length >= 4) {
      return { items: [] as typeof listings, distances: {} as Record<string, number> };
    }
    const localIds = new Set(nearYou.items.slice(0, 4).map((l) => l.id));
    const wider = filterAndSortListings(listings, {
      city: selectedCity,
      radiusKm: -1,
      sort: 'aproape',
      currency,
    });
    return {
      items: wider.items.filter((item) => !localIds.has(item.id)).slice(0, 4),
      distances: wider.distances,
    };
  }, [listings, selectedCity, currency, nearYou.items, nearRadiusKm]);

  // Homepage promoted listings (strictly Pro 30d -> 7 days on homepage, excluding jobs)
  const homepagePromoted = useMemo(() => {
    return listings
      .filter((l) => l.category_id !== 'cat-munca' && isListingHomepagePromoted(l))
      .sort((a, b) => new Date(b.bumped_at).getTime() - new Date(a.bumped_at).getTime())
      .slice(0, 8);
  }, [listings]);

  // Recently added (excluding jobs and items already shown in "Aproape de tine")
  const nearYouShownIds = useMemo(
    () => new Set(nearYou.items.slice(0, 4).map((l) => l.id)),
    [nearYou.items]
  );

  const recentFeed = useMemo(() => {
    const active = listings.filter(
      (l) =>
        l.category_id !== 'cat-munca' &&
        getEffectiveListingStatus(l) === 'active' &&
        !nearYouShownIds.has(l.id)
    );
    const promoted = active
      .filter((l) => isListingPromoted(l))
      .sort((a, b) => new Date(b.bumped_at).getTime() - new Date(a.bumped_at).getTime())
      .slice(0, 2);
    const promotedIds = new Set(promoted.map((l) => l.id));
    const organic = active
      .filter((l) => !promotedIds.has(l.id))
      .sort((a, b) => new Date(b.bumped_at).getTime() - new Date(a.bumped_at).getTime())
      .slice(0, 10);
    return [...promoted, ...organic];
  }, [listings, nearYouShownIds]);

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

  const nextNearRadius = nearRadiusKm < 50 ? 50 : 100;

  const nearRadiusPills: Array<{ label: string; value: number }> = [
    ...(selectedCity !== 'Toată țara'
      ? [
          { label: `Doar ${selectedCity}`, value: 0 },
          { label: '+10 km', value: 10 },
          { label: '+25 km', value: 25 },
          { label: '+50 km', value: 50 },
        ]
      : []),
    { label: 'Toată țara', value: -1 },
  ];

  const nearSeeAllHref =
    nearRadiusKm === -1 || selectedCity === 'Toată țara'
      ? '/anunturi?sort=noi'
      : `/anunturi?oras=${encodeURIComponent(selectedCity)}&raza=${nearRadiusKm}&sort=aproape`;

  return (
    <div className="mx-auto max-w-7xl px-3 pb-6 pt-3 sm:px-6 sm:pt-4">
      <h1 className="sr-only">Găsește aproape de tine, pe Zoona</h1>

      {/* Compact Instant Search Band (v2) */}
      <section ref={searchSectionRef} className="relative">
        {/* Desktop discreet trust row */}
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
          {/* Mobile Row 1 / Desktop Unified Bar */}
          <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-sm transition focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[var(--primary)]/20 lg:rounded-[18px]">
            <div className="flex items-center gap-1.5 lg:grid lg:grid-cols-[1.5fr_1fr_136px_auto] lg:gap-0">
              {/* Query input */}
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

              {/* Desktop inline Location + Radius */}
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
                className="flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-[var(--primary-hover)] lg:px-6 lg:text-base"
              >
                <Search className="h-4 w-4 shrink-0" />
                <span>Caută</span>
              </button>
            </div>
          </div>

          {/* Mobile Row 2: Location + Radius + Filter Icon */}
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

          {/* Mobile Row 3: Compact trust line */}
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

          {/* Desktop Quick search chips + Advanced Filters pill */}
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

      {/* 12 Categories Unboxed (Mobile 2-row horizontal scroll with peek / Desktop 6x2 grid) */}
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
                largeText
                  ? 'gap-2 px-2 py-2.5'
                  : 'gap-1.5 px-1.5 py-2'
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
        <section className="mt-5">
          <Link
            href={`/anunturi?categorie=locuri-de-munca${
              jobsBannerInfo.zoneCity
                ? `&oras=${encodeURIComponent(jobsBannerInfo.zoneCity)}&raza=50`
                : ''
            }`}
            className="group flex items-center justify-between gap-3 rounded-2xl border border-[var(--primary)]/25 bg-[var(--primary-soft)] px-4 py-3 transition hover:border-[var(--primary)] hover:shadow-sm sm:px-5"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)] text-white shadow-xs">
                <Briefcase className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="font-heading text-sm font-extrabold text-[var(--text)] sm:text-base">
                  Joburi noi în zona ta
                  {jobsBannerInfo.zoneCity ? ` (${jobsBannerInfo.zoneCity})` : ''}
                </p>
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  {jobsBannerInfo.count}{' '}
                  {jobsBannerInfo.count === 1 ? 'loc de muncă activ' : 'locuri de muncă active'} — Click aici să le vezi
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--primary)] transition group-hover:translate-x-0.5" />
          </Link>
        </section>
      )}

      {/* Aproape de tine · {Localitate} + Quick Radius Pills */}
      <section className="mt-6 lg:mt-7">
        <div className="mb-3.5 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2 className="font-heading text-lg font-bold text-[var(--text)] sm:text-xl">
              {nearRadiusKm === -1 || selectedCity === 'Toată țara' ? (
                <>
                  Anunțuri în <span className="text-[var(--primary)]">Toată țara</span>
                </>
              ) : (
                <>
                  Aproape de tine · <span className="text-[var(--primary)]">{selectedCity}</span>
                </>
              )}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Predare personală, cu probă pe loc
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 lg:justify-end">
            <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5 lg:flex-initial lg:overflow-visible lg:pb-0">
              {nearRadiusPills.map((pill) => {
                const isActive =
                  selectedCity === 'Toată țara'
                    ? pill.value === -1
                    : nearRadiusKm === pill.value;
                return (
                  <button
                    key={pill.label}
                    type="button"
                    onClick={() => setNearRadiusKm(pill.value)}
                    className={`min-h-[32px] shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      isActive
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-white shadow-xs'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[var(--primary)] hover:text-[var(--primary)]'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            <Link
              href={nearSeeAllHref}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
            >
              Vezi toate <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {nearYou.items.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[var(--primary)]">
              <MapPin className="h-5 w-5" />
            </span>
            <p className="mt-3 font-heading text-base font-bold text-[var(--text)]">
              {nearRadiusKm === 0
                ? `Încă nu sunt anunțuri în ${selectedCity}`
                : `Încă nu sunt anunțuri în ${selectedCity} pe ${nearRadiusKm} km`}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Extinde raza de căutare sau fii primul care publică gratuit în zona ta.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              {selectedCity !== 'Toată țara' && nearRadiusKm >= 0 && nearRadiusKm < 100 && (
                <button
                  type="button"
                  onClick={() => setNearRadiusKm(nextNearRadius)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--primary)] bg-[var(--primary-soft)] px-4 py-2 text-xs font-bold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-white"
                >
                  Caută pe {nextNearRadius} km
                </button>
              )}
              <Link
                href="/publica"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-bold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)]"
              >
                Publică primul anunț
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
            {nearYou.items.slice(0, 4).map((item) => (
              <ListingCard
                key={item.id}
                listing={item}
                distance={nearYou.distances[item.id]}
              />
            ))}
          </div>
        )}
      </section>

      {/* Anunțuri de mai departe (separate honest section when < 4 local listings) */}
      {nearYou.items.length < 4 && fartherListings.items.length > 0 && (
        <section className="mt-8">
          <div className="mb-3.5 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-lg font-bold text-[var(--text)] sm:text-xl">
                Anunțuri de mai departe
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Cele mai apropiate anunțuri din alte orașe
              </p>
            </div>
            <Link
              href="/anunturi?sort=aproape"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
            >
              Vezi toate <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
            {fartherListings.items.map((item) => (
              <ListingCard
                key={item.id}
                listing={item}
                distance={fartherListings.distances[item.id]}
              />
            ))}
          </div>
        </section>
      )}

      {/* Seller Banner: Compact horizontal strip */}
      <section className="mt-8 flex flex-col items-start justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--primary-soft)] px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--surface)] text-[var(--accent)] shadow-xs">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="font-heading text-sm font-bold text-[var(--text)] sm:text-base">
              1 Poză · 2 Preț și detalii · 3 Publici gratuit
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Ai ceva de vândut{selectedCity !== 'Toată țara' ? ` în ${selectedCity}` : ''}? 100% gratuit, direct de pe telefon.
            </p>
          </div>
        </div>
        <Link
          href="/publica"
          className="inline-flex min-h-[40px] w-full shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] px-4 py-2 text-center text-xs font-bold text-[var(--accent-fg)] shadow-xs transition hover:bg-[var(--accent-hover)] sm:w-auto sm:text-sm"
        >
          + Publică gratuit
        </Link>
      </section>

      {/* Anunțuri promovate (horizontal scroll-snap strip on mobile, 4 cols on desktop) */}
      {homepagePromoted.length > 0 && (
        <section className="mt-8">
          <div className="mb-3.5 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-lg font-bold text-[var(--text)] sm:text-xl">
                Anunțuri promovate
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Selecție evidențiată pe Prima Pagină Zoona
              </p>
            </div>
            <Link
              href="/anunturi"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
            >
              Vezi toate <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 lg:grid lg:grid-cols-4 lg:overflow-visible lg:pb-0">
            {homepagePromoted.map((item) => (
              <div
                key={item.id}
                className="w-[64%] shrink-0 snap-start sm:w-[42%] lg:w-auto"
              >
                <ListingCard listing={item} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Adăugate recent (deduplicated against Aproape de tine) */}
      <section className="mt-8">
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-bold text-[var(--text)] sm:text-xl">
            Adăugate recent
          </h2>
          <Link
            href="/anunturi?sort=noi"
            className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
          >
            Explorează <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {!listingsLoaded && recentFeed.length === 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-[18px] border border-[var(--border)] bg-[var(--surface)]"
              >
                <div className="aspect-[4/3] w-full animate-pulse bg-[var(--surface-muted)]" />
                <div className="space-y-2 p-3">
                  <div className="h-4 w-3/4 animate-pulse rounded bg-[var(--surface-muted)]" />
                  <div className="h-4 w-1/2 animate-pulse rounded bg-[var(--surface-muted)]" />
                  <div className="h-3 w-2/3 animate-pulse rounded bg-[var(--surface-muted)]" />
                </div>
              </div>
            ))}
          </div>
        ) : recentFeed.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <p className="font-heading text-base font-bold text-[var(--text)]">
              Încă nu au fost adăugate anunțuri
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Publică în mai puțin de un minut, 100% gratuit și fără comisioane.
            </p>
            <Link
              href="/publica"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-xs font-bold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)]"
            >
              Publică primul anunț gratuit
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {recentFeed.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
