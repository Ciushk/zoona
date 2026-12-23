'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Bookmark, Heart, Sparkles, Trash2 } from 'lucide-react';
import { getEffectiveListingStatus } from '@/lib/listing-lifecycle';
import { buildSavedSearchHref } from '@/lib/saved-search-utils';
import { ListingCard } from '@/components/ListingCard';
import { useMarketplace } from '@/components/MarketplaceProvider';

export default function FavoritesPage() {
  const { listings, favorites, savedSearches, removeSavedSearch } = useMarketplace();
  const [tab, setTab] = useState<'listings' | 'searches'>('listings');

  const favListings = listings.filter(
    (l) => favorites.includes(l.id) && l.status === 'active' && getEffectiveListingStatus(l) === 'active'
  );

  return (
    <div className="mx-auto max-w-7xl px-3 py-5 sm:px-6 sm:py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-extrabold text-[var(--text)]">
          Favorite și căutări salvate
        </h1>

        <div className="flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
          <button
            type="button"
            onClick={() => setTab('listings')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              tab === 'listings'
                ? 'bg-[var(--primary)] text-white'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Heart className="h-3.5 w-3.5" />
            Anunțuri ({favListings.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('searches')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              tab === 'searches'
                ? 'bg-[var(--primary)] text-white'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            Căutări ({savedSearches.length})
          </button>
        </div>
      </div>

      {tab === 'listings' ? (
        favListings.length === 0 ? (
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-12 text-center">
            <Heart className="mx-auto h-10 w-10 text-[var(--text-subtle)]" />
            <h2 className="mt-3 font-heading text-lg font-bold">Niciun anunț salvat</h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Apasă pe inimă la anunțurile care te interesează pentru a le găsi rapid aici.
            </p>
            <Link
              href="/anunturi"
              className="mt-5 inline-block rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white"
            >
              Vezi anunțuri
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {favListings.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        )
      ) : savedSearches.length === 0 ? (
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-12 text-center">
          <Bookmark className="mx-auto h-10 w-10 text-[var(--text-subtle)]" />
          <h2 className="mt-3 font-heading text-lg font-bold">Nicio căutare salvată</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Folosește butonul „Salvează căutarea” din bara de filtre.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--primary)]/25 bg-[var(--primary-soft)]/60 px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
              <Sparkles className="h-4 w-4 text-[var(--accent)]" />
              <span>Vrei să vezi toate anunțurile noi din căutările tale salvate într-un singur loc?</span>
            </div>
            <Link
              href="/cont?tab=salvari&highlight=new"
              className="rounded-xl bg-[var(--primary)] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)]"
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
                className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
              >
                <Link href={href} className="min-w-0 flex-1">
                  <p className="font-heading text-sm font-bold text-[var(--primary)] hover:underline">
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
                  className="rounded-xl p-2 text-[var(--text-subtle)] transition hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
