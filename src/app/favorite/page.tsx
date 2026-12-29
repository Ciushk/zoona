'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Bell, Bookmark, Heart, Search, Sparkles, Trash2 } from 'lucide-react';
import { getEffectiveListingStatus } from '@/lib/listing-lifecycle';
import { buildSavedSearchHref } from '@/lib/saved-search-utils';
import { ListingCard } from '@/components/ListingCard';
import { RecentlyViewedStrip } from '@/components/RecentlyViewedStrip';
import { useMarketplace } from '@/components/MarketplaceProvider';

export default function FavoritesPage() {
  const { listings, favorites, savedSearches, removeSavedSearch } = useMarketplace();
  const [tab, setTab] = useState<'listings' | 'searches' | 'alerts'>('listings');

  const favListings = listings.filter(
    (l) => favorites.includes(l.id) && l.status === 'active' && getEffectiveListingStatus(l) === 'active'
  );

  const priceDropListings = favListings.filter(
    (l) => Boolean(l.market_price_hint && l.market_price_hint.toLowerCase().includes('scăzut'))
  );

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-5 pb-[calc(96px+env(safe-area-inset-bottom,0px))] sm:px-6 sm:py-8 lg:pb-[104px]">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-extrabold text-[var(--text)]">
          Favorite și alerte
        </h1>

        <div className="no-scrollbar flex max-w-full items-center gap-1.5 overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1">
          <button
            type="button"
            onClick={() => setTab('listings')}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              tab === 'listings'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Heart className="h-3.5 w-3.5" />
            <span>Anunțuri salvate ({favListings.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('searches')}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              tab === 'searches'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>Căutări salvate ({savedSearches.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('alerts')}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              tab === 'alerts'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Bell className="h-3.5 w-3.5" />
            <span>Alerte preț ({priceDropListings.length})</span>
          </button>
        </div>
      </div>

      {tab === 'listings' ? (
        favListings.length === 0 ? (
          <div className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-10 text-center shadow-sm sm:p-12">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[#2563EB] dark:text-[#60A5FA]">
              <Heart className="h-6 w-6" />
            </span>
            <h2 className="mt-4 font-heading text-lg font-extrabold text-[var(--text)]">
              Niciun anunț salvat
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm">
              Apasă pe inimă la anunțurile care te interesează pentru a le găsi rapid aici.
            </p>
            <Link
              href="/anunturi"
              className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
            >
              <Search className="h-4 w-4" />
              <span>Explorează anunțuri</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-[14px] gap-y-5 lg:grid-cols-4 lg:gap-x-[18px] lg:gap-y-7 xl:grid-cols-5">
            {favListings.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        )
      ) : tab === 'searches' ? (
        savedSearches.length === 0 ? (
          <div className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-10 text-center shadow-sm sm:p-12">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[#2563EB] dark:text-[#60A5FA]">
              <Bookmark className="h-6 w-6" />
            </span>
            <h2 className="mt-4 font-heading text-lg font-extrabold text-[var(--text)]">
              Nu ai nicio căutare salvată încă
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm">
              Salvează orice căutare cu filtrele tale preferate și te anunțăm imediat pe email și
              notificări Push când apar anunțuri noi potrivite.
            </p>
            <Link
              href="/anunturi"
              className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
            >
              <Search className="h-4 w-4" />
              <span>Explorează anunțuri</span>
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2563EB]/25 bg-[var(--primary-soft)]/60 px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
                <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                <span>Vrei să vezi toate anunțurile noi din căutările tale salvate într-un singur loc?</span>
              </div>
              <Link
                href="/cont?tab=salvari&highlight=new"
                className="inline-flex min-h-[44px] items-center rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1D4ED8]"
              >
                Vezi anunțurile noi →
              </Link>
            </div>

            {savedSearches.map((ss) => {
              const href = buildSavedSearchHref(ss);
              const summaryText = ss.filters?.summary || ss.label;

              return (
                <div
                  key={ss.id}
                  className="flex items-center justify-between gap-3 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
                >
                  <Link href={href} className="min-w-0 flex-1">
                    <p className="font-heading text-sm font-bold text-[#2563EB] hover:underline dark:text-[#60A5FA]">
                      {summaryText}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-subtle)]">
                      Deschide rezultatele cu toate filtrele salvate →
                    </p>
                  </Link>
                  <button
                    type="button"
                    onClick={() => removeSavedSearch(ss.id)}
                    aria-label="Șterge căutarea salvată"
                    className="flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-[var(--text-subtle)] transition hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )
      ) : priceDropListings.length === 0 ? (
        <div className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-10 text-center shadow-sm sm:p-12">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[#2563EB] dark:text-[#60A5FA]">
            <Bell className="h-6 w-6" />
          </span>
          <h2 className="mt-4 font-heading text-lg font-extrabold text-[var(--text)]">
            Alerte de scădere preț
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm">
            Activează „Alertă preț” pe pagina oricărui anunț care te interesează și primești notificare
            push sau email imediat ce vânzătorul reduce prețul.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Link
              href="/anunturi"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
            >
              <Search className="h-4 w-4" />
              <span>Explorează anunțuri</span>
            </Link>
            <Link
              href="/cont?tab=notificari"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-5 py-2.5 text-sm font-bold text-[var(--text)] transition hover:border-[#2563EB]"
            >
              Setări notificări →
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-[14px] gap-y-5 lg:grid-cols-4 lg:gap-x-[18px] lg:gap-y-7 xl:grid-cols-5">
          {priceDropListings.map((item) => (
            <ListingCard key={item.id} listing={item} />
          ))}
        </div>
      )}

      <RecentlyViewedStrip className="mt-8" />
    </div>
  );
}

