'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Briefcase, ChevronUp, LayoutGrid, Search, SlidersHorizontal, Sparkles } from 'lucide-react';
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
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [showAllCategories, setShowAllCategories] = useState(false);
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

  // Collapse when clicking/tapping outside the search section without clearing user input
  useEffect(() => {
    if (!isSearchExpanded && !isAdvancedExpanded) return;

    const handlePointerDownOutside = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest?.('[data-location-search-portal="true"]')) return;
      if (
        searchSectionRef.current &&
        !searchSectionRef.current.contains(event.target as Node)
      ) {
        setIsSearchExpanded(false);
        setIsAdvancedExpanded(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSearchExpanded(false);
        setIsAdvancedExpanded(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDownOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDownOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSearchExpanded, isAdvancedExpanded]);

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

  // Near you (strictly within 25 km around selectedCity, no silent fallback)
  const nearYou = useMemo(() => {
    const exact = filterAndSortListings(listings, {
      city: selectedCity,
      radiusKm: 25,
      sort: 'aproape',
      currency,
    });
    return {
      items: exact.items.slice(0, 8),
      distances: exact.distances,
    };
  }, [listings, selectedCity, currency]);

  // Separate "Anunțuri de mai departe" when fewer than 4 local listings exist
  const fartherListings = useMemo(() => {
    if (nearYou.items.length >= 4) {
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
  }, [listings, selectedCity, currency, nearYou.items]);

  // Homepage promoted listings (all active promoted tiers including bump, excluding jobs)
  const homepagePromoted = useMemo(() => {
    const tierRank = (tier?: string) => {
      if (tier === 'pro_30d' || tier === 'boost_14d') return 4;
      if (tier === 'standard_7d' || tier === 'promoted_7d') return 3;
      if (tier === 'start_3d') return 2;
      if (tier === 'bump') return 1;
      return 0;
    };
    return listings
      .filter(
        (l) =>
          l.category_id !== 'cat-munca' &&
          (isListingHomepagePromoted(l) || isListingPromoted(l))
      )
      .sort((a, b) => {
        const diff = tierRank(b.promotion_tier) - tierRank(a.promotion_tier);
        if (diff !== 0) return diff;
        return new Date(b.bumped_at).getTime() - new Date(a.bumped_at).getTime();
      })
      .slice(0, 8);
  }, [listings]);

  // Recently added with AT MOST 2 promoted slots discretely marked (excluding jobs)
  const recentFeed = useMemo(() => {
    const active = listings.filter(
      (l) => l.category_id !== 'cat-munca' && getEffectiveListingStatus(l) === 'active'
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
  }, [listings]);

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

  return (
    <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
      {/* Compact Hero with Search right at the top (NO ads above search) */}
      <section
        ref={searchSectionRef}
        className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm transition-all duration-300 sm:p-7"
      >
        <h1 className="font-heading text-2xl font-extrabold tracking-tight text-[var(--text)] sm:text-3xl">
          Găsește aproape de tine, pe Zoona
        </h1>

        <form onSubmit={handleSearch} className="mt-4">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-subtle)]" />
              <input
                type="text"
                id="home-search-input"
                value={query}
                onFocus={() => setIsSearchExpanded(true)}
                onClick={() => setIsSearchExpanded(true)}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ce cauți azi? (ex. iphone 14, masina, canapea)"
                aria-expanded={isSearchExpanded}
                className={`w-full min-w-0 rounded-xl border bg-[var(--surface-muted)] pl-10 pr-4 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] transition-all duration-300 focus:bg-[var(--surface)] ${
                  isSearchExpanded
                    ? 'min-h-[56px] border-[var(--primary)] bg-[var(--surface)] py-2.5 ring-2 ring-[var(--primary)]/15'
                    : 'min-h-[48px] border-[var(--border)] py-2'
                }`}
              />
            </div>
            <button
              type="button"
              id="home-advanced-search-btn"
              aria-expanded={isAdvancedExpanded}
              onClick={() => {
                setIsAdvancedExpanded((prev) => {
                  const next = !prev;
                  if (next) setIsSearchExpanded(true);
                  return next;
                });
              }}
              title="Căutare avansată"
              className={`flex shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                isSearchExpanded ? 'min-h-[56px] sm:px-4' : 'min-h-[48px] sm:px-4'
              } ${
                isAdvancedExpanded
                  ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:border-[var(--primary)] hover:text-[var(--primary)]'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4 text-[var(--primary)]" />
              <span className="hidden sm:inline">Căutare avansată</span>
            </button>
          </div>

          <div
            className={`grid transition-all duration-300 ease-out ${
              isSearchExpanded && !isAdvancedExpanded
                ? 'mt-3 grid-rows-[1fr] opacity-100'
                : 'mt-0 grid-rows-[0fr] opacity-0'
            }`}
            aria-hidden={!isSearchExpanded || isAdvancedExpanded}
          >
            <div className="overflow-hidden">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_160px_auto]">
                <UnifiedLocationSearch
                  id="home-location-search"
                  tabIndex={isSearchExpanded ? 0 : -1}
                  value={
                    countyChoice === '__gps__'
                      ? gpsCity || selectedCity
                      : countyChoice === 'Toată țara'
                      ? 'Toată țara'
                      : cityChoice
                  }
                  county={isManualCounty ? countyChoice : ''}
                  placeholder="Caută oraș, comună sau sat..."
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
                  inputClassName="min-h-[48px]"
                />

                <select
                  id="home-radius-select"
                  tabIndex={isSearchExpanded ? 0 : -1}
                  value={radius}
                  onChange={(e) => setRadius(e.target.value)}
                  disabled={countyChoice === 'Toată țara' || (isManualCounty && !cityChoice)}
                  aria-label="Rază kilometri"
                  className="min-h-[48px] w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm font-medium text-[var(--text)] disabled:opacity-50"
                >
                  {RADIUS_OPTIONS.map((r) => (
                    <option key={r.value} value={String(r.value)}>
                      {r.label}
                    </option>
                  ))}
                </select>

                <button
                  type="submit"
                  id="home-search-submit"
                  tabIndex={isSearchExpanded ? 0 : -1}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--primary-hover)]"
                >
                  <Search className="h-4 w-4 shrink-0" />
                  <span>Caută</span>
                </button>
              </div>

              {/* Subtle quick search chips */}
              <div className="no-scrollbar mt-3 flex items-center gap-2 overflow-x-auto pb-1 text-xs">
                <span className="shrink-0 font-medium text-[var(--text-subtle)]">Căutări rapide:</span>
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
                    tabIndex={isSearchExpanded ? 0 : -1}
                    className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 font-medium text-[var(--text-muted)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
                  >
                    {chip.label}
                  </Link>
                ))}
              </div>
            </div>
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

      {/* 12 Categories Grid (NO ads mixed in) */}
      <section className="mt-7">
        <div className="mb-3.5 flex items-center justify-between">
          <h2 className="font-heading text-lg font-bold text-[var(--text)] sm:text-xl">
            Categorii principale
          </h2>
          <div className="flex items-center gap-3">
            {showAllCategories && (
              <button
                type="button"
                onClick={() => setShowAllCategories(false)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--primary)] sm:hidden"
              >
                Restrânge <ChevronUp className="h-3.5 w-3.5" />
              </button>
            )}
            <Link
              href="/anunturi"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
            >
              Toate anunțurile <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div
          id="home-categories-grid"
          className={`grid auto-rows-fr ${
            largeText
              ? 'grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4'
              : 'grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6'
          }`}
        >
          {CATEGORIES.map((cat, idx) => {
            const hiddenOnMobile = !showAllCategories && idx >= 5;
            return (
              <Link
                key={cat.id}
                href={`/anunturi/${cat.slug}`}
                className={`group h-full flex-col items-center justify-start rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-center transition hover:border-[var(--primary)]/40 hover:shadow-sm ${
                  largeText
                    ? 'min-h-[132px] gap-2.5 px-3 pb-4 pt-4'
                    : 'min-h-[108px] gap-2 px-2 pb-3 pt-3.5'
                } ${hiddenOnMobile ? 'hidden sm:flex' : 'flex'}`}
              >
                <span
                  className={`flex shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] transition group-hover:scale-105 group-hover:bg-[var(--primary)] group-hover:text-white ${
                    largeText ? 'h-14 w-14' : 'h-11 w-11'
                  }`}
                >
                  <CategoryIcon
                    name={cat.icon}
                    className={largeText ? 'h-7 w-7' : 'h-5 w-5'}
                  />
                </span>
                <span
                  className={`line-clamp-2 text-[var(--text)] ${
                    largeText
                      ? 'text-sm font-bold leading-snug'
                      : 'text-[11px] font-semibold leading-tight sm:text-xs'
                  }`}
                >
                  {cat.name}
                </span>
              </Link>
            );
          })}

          {!showAllCategories && (
            <button
              type="button"
              id="home-show-all-categories"
              onClick={() => setShowAllCategories(true)}
              className={`group flex h-full flex-col items-center justify-start rounded-2xl border border-dashed border-[var(--primary)]/40 bg-[var(--primary-soft)]/60 text-center transition hover:border-[var(--primary)] hover:bg-[var(--primary-soft)] sm:hidden ${
                largeText
                  ? 'min-h-[132px] gap-2.5 px-3 pb-4 pt-4'
                  : 'min-h-[108px] gap-2 px-2 pb-3 pt-3.5'
              }`}
            >
              <span
                className={`flex shrink-0 items-center justify-center rounded-xl bg-[var(--primary)] text-white transition group-hover:scale-105 ${
                  largeText ? 'h-14 w-14' : 'h-11 w-11'
                }`}
              >
                <LayoutGrid className={largeText ? 'h-7 w-7' : 'h-5 w-5'} />
              </span>
              <span
                className={`line-clamp-2 text-[var(--primary)] ${
                  largeText
                    ? 'text-sm font-bold leading-snug'
                    : 'text-[11px] font-semibold leading-tight'
                }`}
              >
                Vezi toate categoriile
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Banner Joburi noi în zona ta */}
      {jobsBannerInfo.count > 0 && (
        <section className="mt-6">
          <Link
            href={`/anunturi?categorie=locuri-de-munca${
              jobsBannerInfo.zoneCity
                ? `&oras=${encodeURIComponent(jobsBannerInfo.zoneCity)}&raza=50`
                : ''
            }`}
            className="group flex items-center justify-between gap-3 rounded-2xl border border-[var(--primary)]/25 bg-[var(--primary-soft)] px-4 py-3.5 transition hover:border-[var(--primary)] hover:shadow-sm sm:px-5"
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

      {/* Aproape de tine */}
      <section className="mt-8">
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-lg font-bold text-[var(--text)] sm:text-xl">
              Aproape de tine · <span className="text-[var(--primary)]">{selectedCity}</span>
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Predare personală cu probă pe loc pe Zoona
            </p>
          </div>
          <Link
            href={`/anunturi?oras=${encodeURIComponent(selectedCity)}&raza=25&sort=aproape`}
            className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
          >
            Vezi toate <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {nearYou.items.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <p className="font-heading text-base font-bold text-[var(--text)]">
              Încă nu sunt anunțuri în {selectedCity}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Fii primul care publică un anunț gratuit în zona ta!
            </p>
            <Link
              href="/publica"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)]"
            >
              Publică primul anunț gratuit
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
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
              className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
            >
              Vezi toate <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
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

      {/* Clean free-publish callout (subtle, not an intrusive banner/ad) */}
      <section className="mt-8 flex flex-col items-start justify-between gap-4 rounded-3xl border border-[var(--border)] bg-[var(--primary-soft)] p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface)] text-[var(--accent)] shadow-sm">
            <Sparkles className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-heading text-base font-bold text-[var(--text)] sm:text-lg">
              Ai ceva de vândut în {selectedCity}?
            </h2>
            <p className="mt-0.5 text-sm text-[var(--text-muted)]">
              Publicarea este 100% gratuită în toate categoriile. Postezi în sub 60 de secunde,
              direct de pe telefon.
            </p>
          </div>
        </div>
        <Link
          href="/publica"
          className="w-full shrink-0 rounded-xl bg-[var(--accent)] px-5 py-3 text-center text-sm font-bold text-white shadow-sm transition hover:bg-[var(--accent-hover)] sm:w-auto"
        >
          + Publică gratuit
        </Link>
      </section>

      {/* Anunțuri promovate pe Prima Pagină (Pachet Pro) */}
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
              className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
            >
              Vezi toate <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {homepagePromoted.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        </section>
      )}

      {/* Adăugate recent (max 2 promoted discretely marked) */}
      <section className="mt-8">
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-bold text-[var(--text)] sm:text-xl">
            Adăugate recent
          </h2>
          <Link
            href="/anunturi?sort=noi"
            className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
          >
            Explorează <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {!listingsLoaded && recentFeed.length === 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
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
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[var(--accent-hover)]"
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
