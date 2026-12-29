'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BadgeCheck,
  Building2,
  Clock,
  Globe,
  ShieldCheck,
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
import { fetchReviewsForUser, fetchUsersByIds } from '@/lib/firestore-service';
import { getEffectiveListingStatus } from '@/lib/listing-lifecycle';
import { isBusinessUser, isVerifiedBusinessUser, safeWebsiteUrl } from '@/lib/business-account';
import {
  computeUserRatingStats,
  formatScore10,
  isReviewVisible,
} from '@/lib/ratings';
import type { Review, UserProfile } from '@/lib/types';
import { ListingCard } from '@/components/ListingCard';
import { useMarketplace } from '@/components/MarketplaceProvider';

export function SellerProfileClient({
  sellerId,
  initialSeller,
}: {
  sellerId: string;
  initialSeller?: UserProfile | null;
}) {
  const {
    currentUser,
    getUserById,
    listings,
    reviews,
    transactions,
    replyToReview,
    reportReview,
  } = useMarketplace();
  const cachedSeller = getUserById(sellerId) || initialSeller || null;
  const [fetchedSeller, setFetchedSeller] = useState<UserProfile | null>(null);
  const [fetchedReviews, setFetchedReviews] = useState<Review[] | null>(null);
  const [loadingSeller, setLoadingSeller] = useState<boolean>(!cachedSeller);
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!sellerId) {
      setLoadingSeller(false);
      return;
    }
    let active = true;

    if (!cachedSeller) {
      setLoadingSeller(true);
      fetchUsersByIds([sellerId])
        .then((users) => {
          if (active && users[0]) {
            setFetchedSeller(users[0]);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoadingSeller(false);
        });
    } else {
      setLoadingSeller(false);
    }

    fetchReviewsForUser(sellerId)
      .then((revs) => {
        if (active) setFetchedReviews(revs);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [sellerId, cachedSeller]);

  const seller = cachedSeller || fetchedSeller;

  if (!seller && loadingSeller) {
    return (
      <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-7">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <div className="h-20 w-20 shrink-0 animate-pulse rounded-3xl bg-[var(--surface-muted)]" />
            <div className="w-full flex-1 space-y-2.5">
              <div className="h-6 w-48 animate-pulse rounded-lg bg-[var(--surface-muted)]" />
              <div className="h-4 w-36 animate-pulse rounded-lg bg-[var(--surface-muted)]" />
              <div className="h-6 w-64 animate-pulse rounded-full bg-[var(--surface-muted)]" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!seller) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center sm:py-16">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm sm:p-10">
          <h1 className="font-heading text-2xl font-extrabold text-[var(--text)]">
            Profilul nu a fost găsit
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Acest profil nu mai există sau nu mai este disponibil.
          </p>
          <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/anunturi"
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#2563EB] px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] sm:w-auto"
            >
              Vezi toate anunțurile
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-6 py-2.5 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--primary)] hover:text-[var(--primary)] sm:w-auto"
            >
              Înapoi acasă
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const sellerListings = listings.filter(
    (l) =>
      l.user_id === seller.id &&
      getEffectiveListingStatus(l) === 'active' &&
      !l.hideSellerProfile
  );
  const effectiveReviews = (() => {
    if (!fetchedReviews || fetchedReviews.length === 0) return reviews;
    const map = new Map<string, Review>();
    reviews.forEach((r) => map.set(r.id, r));
    fetchedReviews.forEach((r) => map.set(r.id, r));
    return Array.from(map.values());
  })();
  const sellerReviews = effectiveReviews.filter(
    (r) => r.reviewee_id === seller.id && isReviewVisible(r, effectiveReviews, transactions)
  );
  const stats = computeUserRatingStats(seller, effectiveReviews, transactions);
  const isOwnProfile = Boolean(currentUser && currentUser.id === seller.id);
  const isBusiness = isBusinessUser(seller) && Boolean(seller.businessProfile);
  const bp = isBusiness ? seller.businessProfile : undefined;
  const isVerifiedBiz = isBusiness && isVerifiedBusinessUser(seller);
  const displayName = (isBusiness && bp?.companyName?.trim()) || seller.name;
  const businessWebsite = isBusiness ? safeWebsiteUrl(bp?.website) : null;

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
          {isBusiness && bp?.logoUrl ? (
            <img
              src={bp.logoUrl}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="h-20 w-20 shrink-0 rounded-3xl border border-[var(--border)] object-cover"
            />
          ) : (
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl bg-[var(--primary-soft)] font-heading text-2xl font-extrabold text-[var(--primary)]">
              {isBusiness ? <Building2 className="h-9 w-9" /> : getInitials(seller.name)}
            </div>
          )}
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-2xl font-extrabold text-[var(--text)]">
                {displayName}
              </h1>
              {isVerifiedBiz && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Firmă verificată
                </span>
              )}
              {isBusiness && !isVerifiedBiz && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--primary)]">
                  <Building2 className="h-3.5 w-3.5" />
                  Cont firmă
                </span>
              )}
            </div>
            {isBusiness && bp?.companyName?.trim() && seller.name && seller.name !== bp.companyName && (
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">Persoană de contact: {seller.name}</p>
            )}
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
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success-bg)] px-2.5 py-1 font-semibold text-[#047857] dark:text-[var(--success)]">
                  <BadgeCheck className="h-3.5 w-3.5 text-[#047857] dark:text-[var(--success)]" />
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

            {isBusiness && bp && (
              <div className="mt-4 space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3.5 text-xs text-[var(--text-muted)]">
                {bp.cui && (
                  <p className="font-semibold text-[var(--text)]">
                    CUI: {bp.vatPayer ? `RO${bp.cui}` : bp.cui}
                    {bp.regCom ? ` · ${bp.regCom}` : ''}
                  </p>
                )}
                {bp.description && (
                  <p className="max-w-2xl text-sm leading-relaxed">{bp.description}</p>
                )}
                {bp.schedule && (
                  <p className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[var(--primary)]" />
                    <span>
                      <strong>Program:</strong> {bp.schedule}
                    </span>
                  </p>
                )}
                {businessWebsite && (
                  <a
                    href={businessWebsite}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-semibold text-[var(--text)] hover:border-[var(--primary)]"
                  >
                    <Globe className="h-3.5 w-3.5 text-[var(--primary)]" />
                    <span>Website firmă</span>
                  </a>
                )}
              </div>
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
                        <p className="text-xs text-[var(--text-muted)]">
                          {rev.listing_title || 'Tranzacție Zoona'} · {formatRelativeTimeRo(rev.created_at)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-xl bg-[var(--success-bg)] px-2.5 py-1 font-heading text-xs font-extrabold text-[#047857] dark:text-[var(--success)]">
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
                          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-2.5 text-base text-[var(--text)]"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleReplySubmit(rev.id)}
                            className="min-h-[44px] rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#1D4ED8]"
                          >
                            Publică răspunsul
                          </button>
                          <button
                            type="button"
                            onClick={() => setReplyOpenId(null)}
                            className="min-h-[44px] rounded-lg border border-[var(--border)] px-3.5 py-2 text-xs text-[var(--text-muted)]"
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
                        className="inline-flex min-h-[44px] items-center gap-1 py-2 text-xs font-semibold text-[var(--primary)] hover:underline"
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
                      className="inline-flex min-h-[44px] items-center gap-1 py-2 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--danger)]"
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
