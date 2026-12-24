'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Star } from 'lucide-react';
import { computeUserRatingStats, formatScore10 } from '@/lib/ratings';
import { useMarketplace } from '@/components/MarketplaceProvider';
import { MyReviewsPanel } from '@/components/MyReviewsPanel';

export default function UserRatingsPage() {
  const { currentUser, openAuthModal, reviews, transactions } = useMarketplace();

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-lg px-4 py-14 text-center">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 shadow-sm">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
            <Star className="h-7 w-7" />
          </span>
          <h1 className="mt-4 font-heading text-2xl font-extrabold text-[var(--text)]">
            Evaluările mele
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Intră în cont pentru a evalua tranzacțiile finalizate și pentru a vedea recenziile primite.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="mt-6 min-h-[44px] w-full rounded-xl bg-[#2563EB] py-3.5 text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
          >
            Intră în cont
          </button>
        </div>
      </div>
    );
  }

  const stats = computeUserRatingStats(currentUser, reviews, transactions);

  return (
    <div className="mx-auto max-w-4xl px-3 py-5 sm:px-6 sm:py-8">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <Link
            href="/cont"
            className="inline-flex min-h-[44px] items-center gap-1 py-2 text-xs font-semibold text-[var(--primary)] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Înapoi la Contul meu
          </Link>
          <h1 className="mt-1 font-heading text-2xl font-extrabold text-[var(--text)]">
            Evaluările mele
          </h1>
        </div>
        <div className="flex items-center gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs">
          <Star className="h-4 w-4 fill-[#F59E0B] text-[#F59E0B]" />
          <span className="font-heading font-bold text-[var(--text)]">
            {stats.count > 0 ? `${formatScore10(stats.avg)} / 10` : 'Momentan fără evaluare'}
          </span>
        </div>
      </div>

      <MyReviewsPanel />
    </div>
  );
}
