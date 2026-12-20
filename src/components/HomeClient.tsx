'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, MapPin, Search, Sparkles } from 'lucide-react';
import { CATEGORIES } from '@/lib/categories';
import { RADIUS_OPTIONS, ROMANIAN_CITIES } from '@/lib/locations';
import { filterAndSortListings, isListingPromoted } from '@/lib/search';
import { CategoryIcon } from './CategoryIcon';
import { ListingCard } from './ListingCard';
import { useMarketplace } from './MarketplaceProvider';

const HOME_SEARCH_SESSION_KEY = 'zoona_home_search_draft';

export function HomeClient() {
  const router = useRouter();
  const {
    listings,
    selectedCity,
    setSelectedCity,
    gpsCity,
    gpsLoading,
    requestGpsLocation,
    currency,
  } = useMarketplace();
  const [query, setQuery] = useState('');
  const [cityChoice, setCityChoice] = useState<string>('__gps__');
  const [radius, setRadius] = useState('25');
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const searchSectionRef = useRef<HTMLElement | null>(null);
  const hydratedDraftRef = useRef(false);

  // Restore typed search draft for the lifetime of the browser tab/page
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(HOME_SEARCH_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          query?: string;
          cityChoice?: string;
          radius?: string;
        };
        if (typeof parsed.query === 'string') setQuery(parsed.query);
        if (typeof parsed.cityChoice === 'string') setCityChoice(parsed.cityChoice);
        if (typeof parsed.radius === 'string') setRadius(parsed.radius);
      }
    } catch {
      // Ignore storage errors
    } finally {
      hydratedDraftRef.current = true;
    }
  }, []);

  useEffect(() => {
    if (!hydratedDraftRef.current) return;
    try {
      window.sessionStorage.setItem(
        HOME_SEARCH_SESSION_KEY,
        JSON.stringify({ query, cityChoice, radius })
      );
    } catch {
      // Ignore storage errors
    }
  }, [query, cityChoice, radius]);

  // Collapse when clicking/tapping outside the search section without clearing user input
  useEffect(() => {
    if (!isSearchExpanded) return;

    const handlePointerDownOutside = (event: PointerEvent) => {
      if (
        searchSectionRef.current &&
        !searchSectionRef.current.contains(event.target as Node)
      ) {
        setIsSearchExpanded(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSearchExpanded(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDownOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDownOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSearchExpanded]);

  const resolvedCity =
    cityChoice === '__gps__' ? gpsCity || selectedCity : cityChoice;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (resolvedCity && resolvedCity !== 'Toată țara') {
      params.set('oras', resolvedCity);
      if (cityChoice !== '__gps__') {
        setSelectedCity(resolvedCity);
      }
      if (radius && radius !== '-1') params.set('raza', radius);
    }
    router.push(`/anunturi${params.toString() ? `?${params.toString()}` : ''}`);
  };

  // Near you (filtered around selectedCity with 25 km default, fallback nationwide)
  const nearYou = useMemo(() => {
    const exact = filterAndSortListings(listings, {
      city: selectedCity,
      radiusKm: 25,
      sort: 'aproape',
      currency,
    });
    if (exact.items.length >= 4) {
      return {
        items: exact.items.slice(0, 8),
        distances: exact.distances,
      };
    }
    const wider = filterAndSortListings(listings, {
      city: selectedCity,
      radiusKm: -1,
      sort: 'aproape',
      currency,
    });
    return {
      items: wider.items.slice(0, 8),
      distances: wider.distances,
    };
  }, [listings, selectedCity, currency]);

  // Recently added with AT MOST 2 promoted slots discretely marked
  const recentFeed = useMemo(() => {
    const active = listings.filter((l) => l.status === 'active');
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

  return (
    <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
      {/* Compact Hero with Search right at the top (NO ads above search) */}
      <section
        ref={searchSectionRef}
        className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm transition-all duration-300 sm:p-7"
      >
        <h1 className="font-heading text-2xl font-extrabold tracking-tight text-[var(--text)] sm:text-3xl">
          Găsește aproape de tine, pe zonă
        </h1>

        <form onSubmit={handleSearch} className="mt-4">
          <div className="relative">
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
              className={`w-full rounded-xl border bg-[var(--surface-muted)] pl-10 pr-4 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] transition-all duration-300 focus:bg-[var(--surface)] ${
                isSearchExpanded
                  ? 'h-14 border-[var(--primary)] bg-[var(--surface)] ring-2 ring-[var(--primary)]/15'
                  : 'h-12 border-[var(--border)]'
              }`}
            />
          </div>

          <div
            className={`grid transition-all duration-300 ease-out ${
              isSearchExpanded
                ? 'mt-3 grid-rows-[1fr] opacity-100'
                : 'mt-0 grid-rows-[0fr] opacity-0'
            }`}
            aria-hidden={!isSearchExpanded}
          >
            <div className="overflow-hidden">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_160px_auto]">
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--primary)]" />
                  <select
                    id="home-city-select"
                    tabIndex={isSearchExpanded ? 0 : -1}
                    value={cityChoice}
                    onChange={async (e) => {
                      const nextCity = e.target.value;
                      setCityChoice(nextCity);
                      if (nextCity === '__gps__') {
                        if (radius === '-1') setRadius('25');
                        await requestGpsLocation(false);
                      } else if (nextCity === 'Toată țara') {
                        setRadius('-1');
                      } else if (radius === '-1') {
                        setRadius('25');
                      }
                    }}
                    aria-label="Oraș"
                    className="h-12 w-full appearance-none rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] pl-9 pr-3 text-sm font-medium text-[var(--text)]"
                  >
                    <option value="__gps__">
                      {gpsLoading
                        ? 'Se detectează locația...'
                        : `Folosește locația mea (${gpsCity || selectedCity})`}
                    </option>
                    <option value="Toată țara">Toată țara</option>
                    {ROMANIAN_CITIES.map((c) => (
                      <option key={c.slug} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <select
                  id="home-radius-select"
                  tabIndex={isSearchExpanded ? 0 : -1}
                  value={radius}
                  onChange={(e) => setRadius(e.target.value)}
                  disabled={cityChoice === 'Toată țara'}
                  aria-label="Rază kilometri"
                  className="h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm font-medium text-[var(--text)] disabled:opacity-50"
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
                  className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-6 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--primary-hover)]"
                >
                  <Search className="h-4 w-4" />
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
      </section>

      {/* 12 Categories Grid (NO ads mixed in) */}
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

        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
          {CATEGORIES.map((cat) => (
            <Link
              key={cat.id}
              href={`/anunturi/${cat.slug}`}
              className="group flex flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-2 py-3.5 text-center transition hover:border-[var(--primary)]/40 hover:shadow-sm"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] transition group-hover:scale-105 group-hover:bg-[var(--primary)] group-hover:text-white">
                <CategoryIcon name={cat.icon} className="h-5 w-5" />
              </span>
              <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-[var(--text)] sm:text-xs">
                {cat.name}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Aproape de tine */}
      <section className="mt-8">
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-lg font-bold text-[var(--text)] sm:text-xl">
              Aproape de tine · <span className="text-[var(--primary)]">{selectedCity}</span>
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Predare personală cu probă pe loc în zona ta
            </p>
          </div>
          <Link
            href={`/anunturi?oras=${encodeURIComponent(selectedCity)}&raza=25&sort=aproape`}
            className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
          >
            Vezi toate <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {nearYou.items.slice(0, 4).map((item) => (
            <ListingCard
              key={item.id}
              listing={item}
              distance={nearYou.distances[item.id]}
            />
          ))}
        </div>
      </section>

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

      {/* Adăugate recent (max 2 promoted discretely marked) */}
      <section className="mt-8">
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-lg font-bold text-[var(--text)] sm:text-xl">
              Adăugate recent
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Maxim 2 anunțuri promovate discret în primele poziții
            </p>
          </div>
          <Link
            href="/anunturi?sort=noi"
            className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
          >
            Explorează <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {recentFeed.map((item) => (
            <ListingCard key={item.id} listing={item} />
          ))}
        </div>
      </section>
    </div>
  );
}
