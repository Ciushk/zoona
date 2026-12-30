'use client';

import { PriceDisplay } from '@/components/PriceDisplay';
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  Bookmark,
  CheckCheck,
  Clock,
  ExternalLink,
  MapPin,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { formatListingPriceText } from '@/lib/diacritics';
import {
  buildSavedSearchHref,
  getListingThumbnailUrl,
  savedSearchToFilters,
} from '@/lib/saved-search-utils';
import { filterAndSortListings } from '@/lib/search';
import type { Listing, SavedSearch } from '@/lib/types';
import { useMarketplace } from './MarketplaceProvider';

const LAST_SEEN_STORAGE_KEY = 'zoona_saved_searches_last_seen_at';
const NEW_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

interface MatchedSavedListing {
  listing: Listing;
  matchedLabels: string[];
  isStrictlyNew: boolean;
}

function readLastSeenMs(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(LAST_SEEN_STORAGE_KEY);
    if (!raw) return 0;
    const ms = new Date(raw).getTime();
    return Number.isFinite(ms) ? ms : 0;
  } catch {
    return 0;
  }
}

function formatPublishedLabel(isoDate: string, nowMs: number): string {
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffMin = Math.max(0, Math.floor((nowMs - ts) / 60000));
  if (diffMin < 60) return diffMin <= 1 ? 'acum 1 min' : `acum ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return diffHours === 1 ? 'acum 1 oră' : `acum ${diffHours} ore`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays <= 7) return diffDays === 1 ? 'ieri' : `acum ${diffDays} zile`;
  return new Date(ts).toLocaleDateString('ro-RO', {
    timeZone: 'Europe/Bucharest',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function SavedSearchesTab({ highlightNew = false }: { highlightNew?: boolean }) {
  const {
    currentUser,
    listings,
    savedSearches,
    removeSavedSearch,
    currency,
    showToast,
  } = useMarketplace();

  const [nowMs] = useState<number>(() => Date.now());
  const [lastSeenMs, setLastSeenMs] = useState<number>(() => readLastSeenMs());
  const [markedSeenNow, setMarkedSeenNow] = useState(false);

  const { newMatches, perSearchCounts } = useMemo(() => {
    const countsBySearch: Record<string, number> = {};
    const matchedMap = new Map<string, MatchedSavedListing>();
    const sevenDaysAgo = nowMs - NEW_WINDOW_MS;

    for (const ss of savedSearches) {
      const filters = savedSearchToFilters(ss);
      const res = filterAndSortListings(listings, filters);
      const eligible = res.items.filter(
        (item) => !currentUser || item.user_id !== currentUser.id
      );
      countsBySearch[ss.id] = eligible.length;

      const searchCreatedMs = new Date(ss.created_at).getTime();
      const searchLabel = ss.filters?.summary || ss.label;

      for (const item of eligible) {
        const createdMs = new Date(item.created_at).getTime();
        const isAfterLastSeen = lastSeenMs > 0 ? createdMs > lastSeenMs : true;
        const isAfterSaved = Number.isFinite(searchCreatedMs)
          ? createdMs >= searchCreatedMs
          : false;
        const isRecent = Number.isFinite(createdMs) && createdMs >= sevenDaysAgo;
        const strictlyNew = !markedSeenNow && isAfterLastSeen && (isAfterSaved || isRecent);

        const existing = matchedMap.get(item.id);
        if (existing) {
          if (!existing.matchedLabels.includes(searchLabel)) {
            existing.matchedLabels.push(searchLabel);
          }
          if (strictlyNew) existing.isStrictlyNew = true;
        } else {
          matchedMap.set(item.id, {
            listing: item,
            matchedLabels: [searchLabel],
            isStrictlyNew: strictlyNew,
          });
        }
      }
    }

    const allSorted = Array.from(matchedMap.values()).sort(
      (a, b) =>
        new Date(b.listing.created_at).getTime() - new Date(a.listing.created_at).getTime()
    );

    const strictlyNewList = allSorted.filter((entry) => entry.isStrictlyNew);
    const displayedNew =
      strictlyNewList.length > 0
        ? strictlyNewList
        : highlightNew && !markedSeenNow
        ? allSorted
        : [];

    return {
      newMatches: displayedNew,
      perSearchCounts: countsBySearch,
    };
  }, [currentUser, highlightNew, lastSeenMs, listings, markedSeenNow, nowMs, savedSearches]);

  const handleMarkAllSeen = () => {
    const nowIso = new Date().toISOString();
    try {
      window.localStorage.setItem(LAST_SEEN_STORAGE_KEY, nowIso);
    } catch {
      // ignore storage errors
    }
    setLastSeenMs(new Date(nowIso).getTime());
    setMarkedSeenNow(true);
    showToast('Anunțurile noi au fost marcate ca văzute.');
  };

  if (savedSearches.length === 0) {
    return (
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-10 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
          <Bookmark className="h-6 w-6" />
        </span>
        <h2 className="mt-4 font-heading text-lg font-extrabold text-[var(--text)]">
          Nu ai nicio căutare salvată încă
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-muted)]">
          Salvează orice căutare cu filtrele tale preferate și te anunțăm imediat pe email și
          notificări Push când apar anunțuri noi potrivite.
        </p>
        <Link
          href="/anunturi"
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)]"
        >
          <Search className="h-4 w-4" />
          Explorează anunțuri
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Secțiune dedicată în partea de sus: Anunțuri noi din căutările tale salvate */}
      {(newMatches.length > 0 || highlightNew) && (
        <section
          id="saved-searches-new-matches"
          aria-labelledby="saved-searches-new-heading"
          className={`rounded-3xl border p-4 sm:p-5 ${
            highlightNew
              ? 'border-[var(--primary)]/40 bg-[var(--primary-soft)]/50 ring-2 ring-[var(--primary)]/15'
              : 'border-[var(--border)] bg-[var(--surface)]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-white shadow-sm">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="saved-searches-new-heading"
                    className="font-heading text-base font-extrabold text-[var(--text)] sm:text-lg"
                  >
                    Anunțuri noi din căutările tale salvate
                  </h2>
                  {newMatches.length > 0 && (
                    <span className="rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-xs font-extrabold text-white">
                      {newMatches.length}{' '}
                      {newMatches.length === 1 ? 'anunț nou' : 'anunțuri noi'}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  Ordonate de la cele mai recent publicate, potrivite căutărilor tale salvate.
                </p>
              </div>
            </div>

            {newMatches.length > 0 && (
              <button
                type="button"
                onClick={handleMarkAllSeen}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--text-muted)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Marchează ca văzute
              </button>
            )}
          </div>

          {newMatches.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-6 text-center">
              <p className="text-sm font-bold text-[var(--text)]">
                Ești la zi cu toate anunțurile noi!
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Te anunțăm imediat pe email și Push când apare un anunț nou potrivit filtrelor tale.
              </p>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {newMatches.map(({ listing, matchedLabels }) => {
                const thumb = getListingThumbnailUrl(listing);
                const priceLabel = formatListingPriceText(listing, currency);
                const locationLabel =
                  listing.county && listing.county !== listing.city
                    ? `${listing.city}, ${listing.county}`
                    : listing.city || listing.county || 'România';

                return (
                  <Link
                    key={listing.id}
                    href={`/anunt/${listing.slug}-${listing.id}`}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm transition hover:-translate-y-0.5 hover:border-[var(--primary)]/50 hover:shadow-md"
                  >
                    <div className="relative h-40 w-full overflow-hidden bg-[var(--surface-muted)]">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={listing.title}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-[var(--primary-soft)] text-xs font-bold text-[var(--primary)]">
                          Zoona · Fără poză
                        </div>
                      )}
                      <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow">
                        Nou
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col p-3.5">
                      <h3 className="line-clamp-2 font-heading text-sm font-bold leading-snug text-[var(--text)] group-hover:text-[var(--primary)]">
                        {listing.title}
                      </h3>

                      {listing.priceType === 'on_request' ? (
                        <div className="mt-1.5 flex">
                          <PriceDisplay priceType="on_request" />
                        </div>
                      ) : (
                        <p className="mt-1.5 inline-flex w-fit rounded-lg bg-[var(--primary-soft)] px-2 py-0.5 text-sm font-extrabold text-[var(--primary)]">
                          {priceLabel}
                        </p>
                      )}

                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3 text-[11px] text-[var(--text-muted)]">
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="h-3 w-3 shrink-0 text-[var(--text-subtle)]" />
                          <span className="truncate">{locationLabel}</span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1">
                          <Clock className="h-3 w-3 text-[var(--text-subtle)]" />
                          {formatPublishedLabel(listing.created_at, nowMs)}
                        </span>
                      </div>

                      {matchedLabels.length > 0 && (
                        <p className="mt-2 truncate border-t border-[var(--border)] pt-2 text-[11px] text-[var(--text-subtle)]">
                          Din: <strong className="text-[var(--text-muted)]">{matchedLabels[0]}</strong>
                        </p>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Lista căutărilor salvate */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-base font-extrabold text-[var(--text)] sm:text-lg">
              Căutările mele salvate ({savedSearches.length})
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Primești alerte automate pe email și Push pentru aceste căutări.
            </p>
          </div>
          <Link
            href="/cont?tab=notificari"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--primary)] transition hover:border-[var(--primary)]"
          >
            <Bell className="h-3.5 w-3.5" />
            Setări alerte
          </Link>
        </div>

        <div className="space-y-2.5">
          {savedSearches.map((ss: SavedSearch) => {
            const href = buildSavedSearchHref(ss);
            const summaryText = ss.filters?.summary || ss.label;
            const matchCount = perSearchCounts[ss.id] ?? 0;

            return (
              <div
                key={ss.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm transition hover:border-[var(--primary)]/40"
              >
                <Link href={href} className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-heading text-sm font-bold text-[var(--primary)] hover:underline">
                      {summaryText}
                    </p>
                    <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-muted)]">
                      {matchCount} {matchCount === 1 ? 'anunț activ' : 'anunțuri active'}
                    </span>
                  </div>
                  <p className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--text-subtle)]">
                    <span>Deschide rezultatele cu toate filtrele salvate</span>
                    <ExternalLink className="h-3 w-3" />
                  </p>
                </Link>
                <button
                  type="button"
                  onClick={() => removeSavedSearch(ss.id)}
                  aria-label="Șterge căutarea salvată"
                  className="rounded-xl p-2 text-[var(--text-subtle)] transition hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
