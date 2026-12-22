'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  BadgeCheck,
  Clock,
  Flag,
  MapPin,
  MessageSquareReply,
  Star,
} from 'lucide-react';
import {
  formatMemberSinceRo,
  formatRelativeTimeRo,
  formatResponseTimeRo,
  getInitials,
} from '@/lib/diacritics';
import {
  computeUserRatingStats,
  formatScore10,
  isReviewVisible,
} from '@/lib/ratings';
import { ListingCard } from '@/components/ListingCard';
import { useMarketplace } from '@/components/MarketplaceProvider';

export function SellerProfileClient({ sellerId }: { sellerId: string }) {
  const {
    currentUser,
    getUserById,
    listings,
    reviews,
    transactions,
    replyToReview,
    reportReview,
  } = useMarketplace();
  const seller = getUserById(sellerId);
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  if (!seller) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-heading text-2xl font-bold">Profil negăsit</h1>
        <Link href="/anunturi" className="mt-4 inline-block text-sm font-bold text-[var(--primary)]">
          ← Înapoi la anunțuri
        </Link>
      </div>
    );
  }

  const sellerListings = listings.filter((l) => l.user_id === seller.id && l.status === 'active');
  const sellerReviews = reviews.filter(
    (r) => r.reviewee_id === seller.id && isReviewVisible(r, reviews, transactions)
  );
  const stats = computeUserRatingStats(seller, reviews, transactions);
  const isOwnProfile = Boolean(currentUser && currentUser.id === seller.id);

  const handleReplySubmit = (reviewId: string) => {
    const res = replyToReview(reviewId, replyDrafts[reviewId] || '');
    if (res.ok) {
      setReplyOpenId(null);
      setReplyDrafts((prev) => ({ ...prev, [reviewId]: '' }));
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-7">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl bg-[var(--primary-soft)] font-heading text-2xl font-extrabold text-[var(--primary)]">
            {getInitials(seller.name)}
          </div>
          <div className="flex-1">
            <h1 className="font-heading text-2xl font-extrabold text-[var(--text)]">
              {seller.name}
            </h1>
            <p className="mt-0.5 text-sm text-[var(--text-muted)]">
              Pe Zoona din {formatMemberSinceRo(seller.created_at)}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--warning-bg)] px-2.5 py-1 font-bold text-[#B45309] dark:text-amber-300">
                <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                {stats.count > 0 ? (
                  <>
                    {formatScore10(stats.avg)} / 10 · {stats.count}{' '}
                    {stats.count === 1 ? 'evaluare' : 'evaluări'}
                  </>
                ) : (
                  'Momentan fără evaluare'
                )}
              </span>
              {seller.phone_verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success-bg)] px-2.5 py-1 font-semibold text-[#047857]">
                  <BadgeCheck className="h-3.5 w-3.5 text-[var(--success)]" />
                  Telefon verificat
                </span>
              )}
              {(() => {
                const responseLabel = formatResponseTimeRo(seller);
                if (!responseLabel) return null;
                return (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-1 font-medium text-[var(--text-muted)]">
                    <Clock className="h-3.5 w-3.5" />
                    {responseLabel}
                  </span>
                );
              })()}
              {(() => {
                let locLabel = '';
                if (seller.savedAddress?.city || seller.savedAddress?.county) {
                  locLabel = [seller.savedAddress.city, seller.savedAddress.county]
                    .filter(Boolean)
                    .join(', ');
                } else {
                  const hasStaleDefault =
                    seller.city === 'Constanța' &&
                    seller.county === 'Constanța' &&
                    (sellerListings.length === 0 ||
                      sellerListings.every((l) => l.city !== 'Constanța'));
                  if (seller.city && !hasStaleDefault) {
                    locLabel =
                      seller.county && seller.city.toLowerCase() !== seller.county.toLowerCase()
                        ? `${seller.city}, ${seller.county}`
                        : seller.city;
                  } else if (sellerListings.length > 0) {
                    const counts = new Map<string, { city: string; county: string; count: number }>();
                    for (const item of sellerListings) {
                      if (!item.city) continue;
                      const key = `${item.city}|${item.county || ''}`;
                      const prev = counts.get(key);
                      counts.set(key, {
                        city: item.city,
                        county: item.county || '',
                        count: (prev?.count || 0) + 1,
                      });
                    }
                    let best: { city: string; county: string; count: number } | null = null;
                    for (const entry of counts.values()) {
                      if (!best || entry.count > best.count) best = entry;
                    }
                    if (best) {
                      locLabel =
                        best.county && best.city.toLowerCase() !== best.county.toLowerCase()
                          ? `${best.city}, ${best.county}`
                          : best.city;
                    }
                  }
                }
                if (!locLabel) return null;
                return (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-1 font-medium text-[var(--text-muted)]">
                    <MapPin className="h-3.5 w-3.5 text-[var(--primary)]" />
                    {locLabel}
                  </span>
                );
              })()}
            </div>

            {/* Role distribution */}
            {(stats.asSellerCount > 0 || stats.asBuyerCount > 0) && (
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                {stats.asSellerAvg !== null && (
                  <span className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1 font-medium text-[var(--text)]">
                    Ca vânzător: <strong>{formatScore10(stats.asSellerAvg)} / 10</strong> ({stats.asSellerCount})
                  </span>
                )}
                {stats.asBuyerAvg !== null && (
                  <span className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1 font-medium text-[var(--text)]">
                    Ca cumpărător: <strong>{formatScore10(stats.asBuyerAvg)} / 10</strong> ({stats.asBuyerCount})
                  </span>
                )}
              </div>
            )}

            {seller.bio && (
              <p className="mt-3 max-w-2xl text-sm text-[var(--text-muted)]">{seller.bio}</p>
            )}
          </div>
        </div>
      </div>

      <section className="mt-8">
        <h2 className="mb-3.5 font-heading text-lg font-bold text-[var(--text)]">
          Anunțuri active ({sellerListings.length})
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {sellerListings.map((item) => (
            <ListingCard key={item.id} listing={item} />
          ))}
        </div>
      </section>

      <section className="mt-8">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-bold text-[var(--text)]">
            Evaluări publicate ({sellerReviews.length})
          </h2>
          <span className="text-xs text-[var(--text-muted)]">
            Evaluările se acordă exclusiv după tranzacții reale marcate ca vândute.
          </span>
        </div>

        {sellerReviews.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            Acest utilizator nu are încă evaluări publicate.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {sellerReviews.map((rev) => {
              const roleBadge = rev.reviewer_role === 'buyer' ? 'Ca vânzător' : 'Ca cumpărător';
              const reviewer = getUserById(rev.reviewer_id);
              return (
                <div
                  key={rev.id}
                  className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-heading text-sm font-bold text-[var(--text)]">
                            {rev.reviewer_name || reviewer?.name || 'Utilizator Zoona'}
                          </p>
                          <span className="rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--primary)]">
                            {roleBadge}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-subtle)]">
                          {rev.listing_title || 'Tranzacție Zoona'} · {formatRelativeTimeRo(rev.created_at)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-xl bg-[var(--success-bg)] px-2.5 py-1 font-heading text-xs font-extrabold text-[#047857]">
                        {formatScore10(rev.overall_score)} / 10
                      </span>
                    </div>

                    {rev.comment && (
                      <p className="mt-2.5 text-sm text-[var(--text-muted)]">{rev.comment}</p>
                    )}

                    {rev.reply_text && (
                      <div className="mt-3 rounded-xl border-l-2 border-[var(--primary)] bg-[var(--surface-muted)] px-3 py-2 text-xs">
                        <p className="font-bold text-[var(--primary)]">Răspunsul lui {seller.name}</p>
                        <p className="mt-0.5 text-[var(--text)]">{rev.reply_text}</p>
                      </div>
                    )}

                    {isOwnProfile && !rev.reply_text && replyOpenId === rev.id && (
                      <div className="mt-3 space-y-2">
                        <textarea
                          rows={2}
                          maxLength={400}
                          value={replyDrafts[rev.id] || ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                          }
                          placeholder="Scrie un răspuns public..."
                          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-2 text-xs text-[var(--text)]"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleReplySubmit(rev.id)}
                            className="rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-bold text-white"
                          >
                            Publică răspunsul
                          </button>
                          <button
                            type="button"
                            onClick={() => setReplyOpenId(null)}
                            className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--text-muted)]"
                          >
                            Anulează
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-2">
                    {isOwnProfile && !rev.reply_text ? (
                      <button
                        type="button"
                        onClick={() => setReplyOpenId(rev.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
                      >
                        <MessageSquareReply className="h-3.5 w-3.5" />
                        Răspunde public
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={() => reportReview(rev.id, 'Conținut nepotrivit')}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-subtle)] hover:text-[var(--danger)]"
                    >
                      <Flag className="h-3 w-3" />
                      Raportează recenzia
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
