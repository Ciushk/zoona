'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BadgeCheck,
  CheckCircle2,
  LogOut,
  Plus,
  Settings,
  Star,
  Trash2,
  TrendingUp,
  User,
} from 'lucide-react';
import { formatPrice, getInitials } from '@/lib/diacritics';
import {
  computeUserRatingStats,
  formatScore10,
  isReviewVisible,
  isTransactionWindowOpen,
} from '@/lib/ratings';
import { isListingPromoted } from '@/lib/search';
import { useMarketplace } from '@/components/MarketplaceProvider';
import { MarkSoldModal } from '@/components/MarkSoldModal';

export default function AccountPage() {
  const {
    currentUser,
    openAuthModal,
    logout,
    listings,
    reviews,
    transactions,
    deleteListing,
    currency,
    setCurrency,
    theme,
    toggleTheme,
  } = useMarketplace();
  const [tab, setTab] = useState<'listings' | 'reviews' | 'settings'>('listings');
  const [markSoldListingId, setMarkSoldListingId] = useState<string | null>(null);

  const pendingToRateCount = useMemo(() => {
    if (!currentUser) return 0;
    return transactions.filter((tx) => {
      if (!isTransactionWindowOpen(tx)) return false;
      const isParticipant = tx.seller_id === currentUser.id || tx.buyer_id === currentUser.id;
      if (!isParticipant) return false;
      if (!tx.buyer_id) return tx.seller_id === currentUser.id;
      return !reviews.some(
        (r) => r.transaction_id === tx.id && r.reviewer_id === currentUser.id
      );
    }).length;
  }, [currentUser, reviews, transactions]);

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-lg px-4 py-14 text-center">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 shadow-sm">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
            <User className="h-7 w-7" />
          </span>
          <h1 className="mt-4 font-heading text-2xl font-extrabold text-[var(--text)]">
            Contul meu Zoona
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Intră în cont pentru a gestiona anunțurile tale gratuite, statusul promovărilor și
            mesajele. (Poți publica și începe draftul oricând fără login!)
          </p>
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="mt-6 w-full rounded-xl bg-[var(--primary)] py-3.5 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)]"
          >
            Intră în cont
          </button>
        </div>
      </div>
    );
  }

  const myListings = listings.filter((l) => l.user_id === currentUser.id);
  const myReviews = reviews.filter(
    (r) => r.reviewee_id === currentUser.id && isReviewVisible(r, reviews, transactions)
  );
  const stats = computeUserRatingStats(currentUser, reviews, transactions);

  return (
    <div className="mx-auto max-w-5xl px-3 py-5 sm:px-6 sm:py-8">
      {/* Header card */}
      <div className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:flex-row sm:items-center">
        <div className="flex items-center gap-3.5">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[var(--primary-soft)] font-heading text-xl font-extrabold text-[var(--primary)]">
            {getInitials(currentUser.name)}
          </div>
          <div>
            <h1 className="font-heading text-xl font-extrabold text-[var(--text)]">
              {currentUser.name}
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              {currentUser.email || currentUser.phone} · {currentUser.city}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
              {currentUser.phone_verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success-bg)] px-2 py-0.5 font-semibold text-[#047857]">
                  <BadgeCheck className="h-3.5 w-3.5 text-[var(--success)]" />
                  Telefon verificat
                </span>
              )}
              <span className="inline-flex items-center gap-1 font-bold text-[var(--text)]">
                <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                {formatScore10(stats.avg)} / 10
              </span>
            </div>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Link
            href="/cont/evaluari"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-3.5 py-2.5 text-xs font-bold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-white"
          >
            <Star className="h-3.5 w-3.5" />
            Evaluările mele
            {pendingToRateCount > 0 && (
              <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                {pendingToRateCount}
              </span>
            )}
          </Link>
          <Link
            href="/publica"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-bold text-white sm:flex-none"
          >
            <Plus className="h-4 w-4" />
            Publică gratuit
          </Link>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Ieșire
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-5 flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
        <button
          type="button"
          onClick={() => setTab('listings')}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === 'listings' ? 'bg-[var(--primary)] text-white' : 'bg-[var(--surface)] text-[var(--text-muted)]'
          }`}
        >
          Anunțurile mele ({myListings.length})
        </button>
        <Link
          href="/cont/evaluari"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--surface)] px-4 py-2 text-xs font-bold text-[var(--text-muted)] transition hover:text-[var(--primary)]"
        >
          Evaluări ({myReviews.length})
          {pendingToRateCount > 0 && (
            <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-bold text-white">
              {pendingToRateCount} de evaluat
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setTab('settings')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === 'settings' ? 'bg-[var(--primary)] text-white' : 'bg-[var(--surface)] text-[var(--text-muted)]'
          }`}
        >
          <Settings className="h-3.5 w-3.5" />
          Setări
        </button>
      </div>

      {/* Tab Content */}
      <div className="mt-5">
        {tab === 'listings' && (
          <div className="space-y-3">
            {myListings.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-10 text-center">
                <p className="font-heading text-base font-bold">Nu ai încă anunțuri publicate</p>
                <Link
                  href="/publica"
                  className="mt-3 inline-block rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-white"
                >
                  + Publică gratuit primul anunț
                </Link>
              </div>
            ) : (
              myListings.map((item) => {
                const promoted = isListingPromoted(item);
                const isSold = item.status === 'sold';
                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:flex-row sm:items-center"
                  >
                    <Link
                      href={`/anunt/${item.slug}-${item.id}`}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      <img
                        src={item.images[0]?.url || '/images/iphone_14_pro.jpg'}
                        alt={item.title}
                        className="h-16 w-20 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-heading text-sm font-bold text-[var(--text)]">
                          {item.title}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {formatPrice(item.price, item.currency)} · {item.city} · {item.views_count} viz.
                        </p>
                        <span
                          className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            isSold
                              ? 'bg-[var(--surface-muted)] text-[var(--text-muted)]'
                              : promoted
                              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                              : 'bg-[var(--success-bg)] text-[#047857]'
                          }`}
                        >
                          {isSold ? 'Vândut' : promoted ? 'Promovat activ' : 'Publicat gratuit'}
                        </span>
                      </div>
                    </Link>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isSold && (
                        <button
                          type="button"
                          onClick={() => setMarkSoldListingId(item.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-3 py-2 text-xs font-bold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Marchează ca vândut
                        </button>
                      )}
                      {!isSold && (
                        <Link
                          href={`/promoveaza/${item.id}`}
                          className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-bold text-white"
                        >
                          <TrendingUp className="h-3.5 w-3.5" />
                          Promovează
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteListing(item.id)}
                        aria-label="Șterge anunțul"
                        className="rounded-xl border border-[var(--border)] p-2 text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'settings' && (
          <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-[var(--text)]">Monedă preferată</p>
                <p className="text-xs text-[var(--text-muted)]">Conversie orientativă automată</p>
              </div>
              <button
                type="button"
                onClick={() => setCurrency(currency === 'RON' ? 'EUR' : 'RON')}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-xs font-bold text-[var(--primary)]"
              >
                {currency === 'RON' ? 'RON (lei)' : 'EUR (€)'}
              </button>
            </div>
            <div className="flex items-center justify-between border-t border-[var(--border)] pt-4">
              <div>
                <p className="text-sm font-bold text-[var(--text)]">Aspect aplicație</p>
                <p className="text-xs text-[var(--text-muted)]">Luminos (implicit) sau întunecat</p>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-xs font-bold text-[var(--text)]"
              >
                {theme === 'dark' ? 'Mod întunecat' : 'Mod luminos'}
              </button>
            </div>
          </div>
        )}
      </div>

      <MarkSoldModal
        listingId={markSoldListingId}
        onClose={() => setMarkSoldListingId(null)}
      />
    </div>
  );
}
