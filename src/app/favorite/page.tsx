'use client';
import { isListingPubliclyVisible } from '@/lib/listing-visibility';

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
    (l) => favorites.includes(l.id) && isListingPubliclyVisible(l)
  );

  const priceDropListings = favListings.filter(
    (l) => Boolean(l.market_price_hint && l.market_price_hint.toLowerCase().includes('scăzut'))
  );

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-5 pb-[calc(96px+env(safe-area-inset-bottom,0px))] sm:px-6 sm:py-8 lg:pb-[104px]">
      <div className="mb-5">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-[var(--text)]">
          Favorite
        </h1>

        <div
          role="tablist"
          aria-label="Secțiuni favorite"
          className="mt-3 flex w-full items-center gap-5 border-b border-[var(--border)] sm:gap-7"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'listings'}
            onClick={() => setTab('listings')}
            className={`relative -mb-px inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap border-b-2 pb-2.5 pt-2 text-[13.5px] font-semibold transition sm:text-sm ${
              tab === 'listings'
                ? 'border-[var(--text)] text-[var(--text)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <span>Salvate</span>
            <span className="tabular-nums text-[var(--text-muted)]">({favListings.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'searches'}
            onClick={() => setTab('searches')}
            className={`relative -mb-px inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap border-b-2 pb-2.5 pt-2 text-[13.5px] font-semibold transition sm:text-sm ${
              tab === 'searches'
                ? 'border-[var(--text)] text-[var(--text)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <span>Căutări</span>
            <span className="tabular-nums text-[var(--text-muted)]">({savedSearches.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'alerts'}
            onClick={() => setTab('alerts')}
            className={`relative -mb-px inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap border-b-2 pb-2.5 pt-2 text-[13.5px] font-semibold transition sm:text-sm ${
              tab === 'alerts'
                ? 'border-[var(--text)] text-[var(--text)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <span>Alerte preț</span>
            <span className="tabular-nums text-[var(--text-muted)]">({priceDropListings.length})</span>
          </button>
        </div>
      </div>

      {tab === 'listings' ? (
        favListings.length === 0 ? (
          <div className="py-12 text-center sm:py-16">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[#2563EB] dark:text-[#60A5FA]">
              <Heart className="h-5 w-5" />
            </span>
            <h2 className="mt-4 font-heading text-lg font-bold text-[var(--text)]">
              Niciun anunț salvat încă
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-[var(--text-muted)]">
              Apasă pe inimă la anunțurile care te interesează pentru a le găsi rapid aici.
            </p>
            <Link
              href="/anunturi"
              className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8]"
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
          <div className="py-12 text-center sm:py-16">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[#2563EB] dark:text-[#60A5FA]">
              <Bookmark className="h-5 w-5" />
            </span>
            <h2 className="mt-4 font-heading text-lg font-bold text-[var(--text)]">
              Nu ai nicio căutare salvată
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-[var(--text-muted)]">
              Salvează orice căutare cu filtrele tale preferate și te anunțăm imediat pe email și
              notificări Push când apar anunțuri noi potrivite.
            </p>
            <Link
              href="/anunturi"
              className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8]"
            >
              <Search className="h-4 w-4" />
              <span>Explorează anunțuri</span>
            </Link>
          </div>
        ) : (
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3.5">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)] sm:text-sm">
                <Sparkles className="h-4 w-4 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
                <span>Vezi toate anunțurile noi din căutările salvate într-un singur loc.</span>
              </div>
              <Link
                href="/cont?tab=salvari&highlight=new"
                className="inline-flex min-h-[44px] items-center text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA] sm:text-sm"
              >
                Vezi anunțurile noi →
              </Link>
            </div>

            <div className="divide-y divide-[var(--border)]">
              {savedSearches.map((ss) => {
                const href = buildSavedSearchHref(ss);
                const summaryText = ss.filters?.summary || ss.label;

                return (
                  <div
                    key={ss.id}
                    className="flex items-center justify-between gap-3 py-3.5"
                  >
                    <Link href={href} className="min-w-0 flex-1 py-1">
                      <p className="truncate font-heading text-sm font-semibold text-[var(--text)] hover:text-[#2563EB] dark:hover:text-[#60A5FA]">
                        {summaryText}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        Deschide rezultatele cu filtrele salvate →
                      </p>
                    </Link>
                    <button
                      type="button"
                      onClick={() => removeSavedSearch(ss.id)}
                      aria-label="Șterge căutarea salvată"
                      className="flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )
      ) : priceDropListings.length === 0 ? (
        <div className="py-12 text-center sm:py-16">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[#2563EB] dark:text-[#60A5FA]">
            <Bell className="h-5 w-5" />
          </span>
          <h2 className="mt-4 font-heading text-lg font-bold text-[var(--text)]">
            Alerte de scădere preț
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-[var(--text-muted)]">
            Activează „Alertă preț” pe pagina oricărui anunț care te interesează și primești notificare
            push sau email imediat ce vânzătorul reduce prețul.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Link
              href="/anunturi"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8]"
            >
              <Search className="h-4 w-4" />
              <span>Explorează anunțuri</span>
            </Link>
            <Link
              href="/cont?tab=notificari"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[var(--border)] px-5 py-2.5 text-sm font-semibold text-[var(--text)] transition hover:border-[#2563EB]"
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

      <RecentlyViewedStrip className="mt-10" />
    </div>
  );
}
