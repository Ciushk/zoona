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

  // Near you (strictly within nearRadiusKm around selectedCity, no silent fallback)
  const nearYou = useMemo(() => {
    const exact = filterAndSortListings(listings, {
      city: selectedCity,
      radiusKm: nearRadiusKm,
      sort: 'aproape',
      currency,
    });
    return {
      items: exact.items.slice(0, 8),
      distances: exact.distances,
    };
  }, [listings, selectedCity, nearRadiusKm, currency]);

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
        return 'bg-blue-50 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300';
      case 'imobiliare':
        return 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300';
      case 'electronice-telefoane':
        return 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300';
      case 'casa-gradina':
        return 'bg-amber-50 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300';
      case 'moda-frumusete':
        return 'bg-pink-50 text-pink-600 dark:bg-pink-500/20 dark:text-pink-300';
      case 'mama-copil':
        return 'bg-rose-50 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300';
      case 'sport-timp-liber':
        return 'bg-cyan-50 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300';
      case 'animale':
        return 'bg-orange-50 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300';
      case 'agro-industrie':
        return 'bg-lime-50 text-lime-700 dark:bg-lime-500/20 dark:text-lime-300';
      case 'servicii':
        return 'bg-violet-50 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300';
      case 'locuri-de-munca':
        return 'bg-sky-50 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300';
      default:
        return 'bg-slate-100 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300';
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

  return (
    <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
      {/* Hero Section */}
      <section
        ref={searchSectionRef}
        className="rounded-[24px] border border-[var(--border)] bg-gradient-to-b from-[var(--surface)] via-[var(--surface)] to-[var(--primary-soft)]/55 p-4 shadow-sm sm:rounded-[28px] sm:p-8"
      >
        <p className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary-soft)] px-3 py-1 text-xs font-bold text-[var(--primary)]">
          Anunțuri locale · predare personală
        </p>

        <h1 className="mt-3 font-heading text-[26px] font-extrabold leading-[1.15] tracking-tight text-[var(--text)] sm:text-[40px]">
          Găsește aproape de tine, pe Zoona
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">
          Publici gratuit în câteva secunde și cumperi sigur, față în față, chiar din orașul tău.
        </p>

        <form onSubmit={handleSearch} className="mt-5">
          {/* Visible search bar: 1 row on desktop, 3 clean rows on mobile, 16px inputs */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-sm">
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-[1.5fr_1fr_145px_auto] lg:items-center">
              <div className="relative min-w-0">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-subtle)]" />
                <input
                  type="text"
                  id="home-search-input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Ce cauți? (ex. iPhone 14, mașină, canapea)"
                  className="min-h-[48px] w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 pl-10 pr-3.5 text-base text-[var(--text)] placeholder:text-[var(--text-subtle)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-[1fr_115px] gap-2 lg:contents">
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
                  inputClassName="min-h-[48px] text-base"
                />

                <select
                  id="home-radius-select"
                  value={radius}
                  onChange={(e) => setRadius(e.target.value)}
                  disabled={countyChoice === 'Toată țara' || (isManualCounty && !cityChoice)}
                  aria-label="Rază kilometri"
                  className="min-h-[48px] w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 px-2.5 py-2 text-base font-medium text-[var(--text)] disabled:opacity-50"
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
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-6 py-2.5 text-base font-bold text-white shadow-xs transition hover:bg-[var(--primary-hover)] lg:min-h-[48px] lg:w-auto"
              >
                <Search className="h-4 w-4 shrink-0" />
                <span>Caută</span>
              </button>
            </div>
          </div>

          {/* Quick search chips + Advanced Filters trigger */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-2 overflow-x-auto pb-1 text-xs">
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
                  className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-medium text-[var(--text-muted)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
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
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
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

        {/* Trust line */}
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" />
            100% gratuit
          </span>
          <span>·</span>
          <span>Publici în sub 60 sec</span>
          <span>·</span>
          <span>Fără comisioane</span>
        </p>

        <AdvancedSearchModal
          inline
          open={isAdvancedExpanded}
          externalQuery={query}
          onClose={() => setIsAdvancedExpanded(false)}
        />
      </section>

      <SavedSearchStories />

      {/* 12 Categories Grid (3 cols mobile / 6 cols desktop) */}
      <section className="mt-7">
        <div className="mb-3.5 flex items-center justify-between">
          <h2 className="font-heading text-lg font-bold text-[var(--text)] sm:text-xl">
            Categorii principale
          </h2>
          <Link
            href="/anunturi"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
          >
            Toate anunțurile <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div
          id="home-categories-grid"
          className={`grid auto-rows-fr ${
            largeText
              ? 'grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4'
              : 'grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-6'
          }`}
        >
          {CATEGORIES.map((cat) => (
            <Link
              key={cat.id}
              href={`/anunturi/${cat.slug}`}
              className={`group flex h-full flex-col items-center justify-start rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-center transition hover:border-[var(--primary)]/40 hover:shadow-sm ${
                largeText
                  ? 'min-h-[132px] gap-2.5 px-3 pb-4 pt-4'
                  : 'min-h-[104px] gap-2 px-2 pb-3 pt-3.5'
              }`}
            >
              <span
                className={`flex shrink-0 items-center justify-center rounded-xl transition group-hover:scale-105 ${categoryTintClass(
                  cat.slug
                )} ${largeText ? 'h-14 w-14' : 'h-11 w-11'}`}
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
          ))}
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

      {/* Aproape de tine · {Localitate} +{rază} km */}
      <section className="mt-8">
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-lg font-bold text-[var(--text)] sm:text-xl">
              Aproape de tine · <span className="text-[var(--primary)]">{selectedCity}</span>{' '}
              {selectedCity !== 'Toată țara' && (
                <span className="text-sm font-semibold text-[var(--text-muted)]">
                  +{nearRadiusKm} km
                </span>
              )}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Predare personală cu probă pe loc pe Zoona
            </p>
          </div>
          <Link
            href={`/anunturi?oras=${encodeURIComponent(selectedCity)}&raza=${nearRadiusKm}&sort=aproape`}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
          >
            Vezi toate <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {nearYou.items.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[var(--primary)]">
              <MapPin className="h-5 w-5" />
            </span>
            <p className="mt-3 font-heading text-base font-bold text-[var(--text)]">
              Încă nu sunt anunțuri în {selectedCity} pe {nearRadiusKm} km
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Extinde raza de căutare sau fii primul care publică gratuit în zona ta.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              {selectedCity !== 'Toată țara' && nearRadiusKm < 100 && (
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
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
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

      {/* Seller Banner: 1 Poză · 2 Preț și descriere · 3 Publici gratuit */}
      <section className="mt-8 flex flex-col items-start justify-between gap-4 rounded-3xl border border-[var(--border)] bg-[var(--primary-soft)] p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface)] text-[var(--accent)] shadow-sm">
            <Sparkles className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-heading text-base font-bold text-[var(--text)] sm:text-lg">
              Ai ceva de vândut în {selectedCity}?
            </h2>
            <p className="mt-1 text-xs font-semibold text-[var(--text)] sm:text-sm">
              1 Poză · 2 Preț și descriere · 3 Publici gratuit
            </p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              100% gratuit în toate categoriile, direct de pe telefon.
            </p>
          </div>
        </div>
        <Link
          href="/publica"
          className="min-h-[44px] w-full shrink-0 rounded-xl bg-[var(--accent)] px-5 py-3 text-center text-sm font-bold text-[var(--accent-fg)] shadow-sm transition hover:bg-[var(--accent-hover)] sm:w-auto"
        >
          Publică gratuit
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
