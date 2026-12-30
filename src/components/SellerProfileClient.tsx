'use client';
import { isListingPubliclyVisible } from '@/lib/listing-visibility';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BadgeCheck,
  Building2,
  Clock,
  Flag,
  Globe,
  MessageSquareReply,
  ShieldCheck,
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
  const [activeTab, setActiveTab] = useState<'listings' | 'reviews'>('listings');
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
      <div className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 shrink-0 animate-pulse rounded-full bg-[var(--surface-muted)] sm:h-20 sm:w-20" />
          <div className="w-full flex-1 space-y-2">
            <div className="h-6 w-48 animate-pulse rounded-lg bg-[var(--surface-muted)]" />
            <div className="h-4 w-40 animate-pulse rounded-lg bg-[var(--surface-muted)]" />
          </div>
        </div>
      </div>
    );
  }

  if (!seller) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 text-center sm:py-20">
        <h1 className="font-heading text-2xl font-bold text-[var(--text)]">
          Profilul nu a fost găsit
        </h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Acest profil nu mai există sau nu mai este disponibil.
        </p>
        <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href="/anunturi"
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8] sm:w-auto"
          >
            Vezi toate anunțurile
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full border border-[var(--border)] px-6 py-2.5 text-sm font-semibold text-[var(--text)] transition hover:border-[#2563EB] sm:w-auto"
          >
            Înapoi acasă
          </Link>
        </div>
      </div>
    );
  }

  const sellerListings = listings.filter(
    (l) =>
      l.user_id === seller.id &&
      isListingPubliclyVisible(l) &&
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
  const responseLabel = formatResponseTimeRo(seller);

  const locLabel = (() => {
    if (seller.savedAddress?.city || seller.savedAddress?.county) {
      return [seller.savedAddress.city, seller.savedAddress.county].filter(Boolean).join(', ');
    }
    const hasStaleDefault =
      seller.city === 'Constanța' &&
      seller.county === 'Constanța' &&
      (sellerListings.length === 0 || sellerListings.every((l) => l.city !== 'Constanța'));
    if (seller.city && !hasStaleDefault) {
      return seller.county && seller.city.toLowerCase() !== seller.county.toLowerCase()
        ? `${seller.city}, ${seller.county}`
        : seller.city;
    }
    if (sellerListings.length > 0) {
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
        return best.county && best.city.toLowerCase() !== best.county.toLowerCase()
          ? `${best.city}, ${best.county}`
          : best.city;
      }
    }
    return '';
  })();

  const handleReplySubmit = (reviewId: string) => {
    const res = replyToReview(reviewId, replyDrafts[reviewId] || '');
    if (res.ok) {
      setReplyOpenId(null);
      setReplyDrafts((prev) => ({ ...prev, [reviewId]: '' }));
    }
  };

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-6 pb-[calc(96px+env(safe-area-inset-bottom,0px))] sm:px-6 sm:py-8 lg:pb-[104px]">
      {/* Open boxless profile hero */}
      <header className="pb-5">
        <div className="flex items-start gap-4 sm:items-center sm:gap-5">
          {isBusiness && bp?.logoUrl ? (
            <img
              src={bp.logoUrl}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="h-16 w-16 shrink-0 rounded-full border border-[var(--border)] object-cover sm:h-20 sm:w-20"
            />
          ) : seller.avatar_url ? (
            <img
              src={seller.avatar_url}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="h-16 w-16 shrink-0 rounded-full border border-[var(--border)] object-cover sm:h-20 sm:w-20"
            />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#DBEAFE] to-[#BFDBFE] font-heading text-xl font-bold tracking-tight text-[#1E3A8A] shadow-sm dark:from-[#1E3A8A] dark:to-[#1D4ED8] dark:text-[#EFF6FF] sm:h-20 sm:w-20 sm:text-2xl">
              {isBusiness ? <Building2 className="h-8 w-8" /> : getInitials(seller.name)}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-xl font-bold tracking-tight text-[var(--text)] sm:text-2xl">
                {displayName}
              </h1>
              {isVerifiedBiz && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Firmă verificată
                </span>
              )}
              {isBusiness && !isVerifiedBiz && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text)]">
                  <Building2 className="h-3.5 w-3.5" />
                  Cont firmă
                </span>
              )}
            </div>

            {isBusiness && bp?.companyName?.trim() && seller.name && seller.name !== bp.companyName && (
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Persoană de contact: {seller.name}
              </p>
            )}

            <p className="mt-0.5 text-[13.5px] text-[var(--text-muted)]">
              Membru din {formatMemberSinceRo(seller.created_at)}
              {locLabel ? ` · ${locLabel}` : ''}
            </p>

            {/* Positive-only discrete pills (no yellow "fără evaluare" badge!) */}
            {(stats.count > 0 || responseLabel || seller.phone_verified) && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                {stats.count > 0 && (
                  <span className="inline-flex h-7 items-center gap-1 rounded-full bg-amber-500/10 px-2.5 font-semibold text-[var(--text)]">
                    <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                    <span className="tabular-nums">{formatScore10(stats.avg)}</span>
                    <span className="font-normal text-[var(--text-muted)]">
                      ({stats.count} {stats.count === 1 ? 'recenzie' : 'recenzii'})
                    </span>
                  </span>
                )}
                {responseLabel && (
                  <span className="inline-flex h-7 items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 font-semibold text-emerald-700 dark:text-emerald-400">
                    <Clock className="h-3.5 w-3.5" />
                    {responseLabel}
                  </span>
                )}
                {seller.phone_verified && (
                  <span className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 font-medium text-[var(--text-muted)]">
                    <BadgeCheck className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                    Telefon verificat
                  </span>
                )}
              </div>
            )}

            {seller.bio && (
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--text-muted)]">
                {seller.bio}
              </p>
            )}
          </div>
        </div>

        {/* Verified ANAF business details — clean 1px top divider, no heavy box */}
        {isBusiness && bp && (bp.cui || bp.description || bp.schedule || businessWebsite) && (
          <div className="mt-5 space-y-2 border-t border-[var(--border)] pt-4 text-sm text-[var(--text-muted)]">
            {bp.cui && (
              <p className="text-xs font-semibold text-[var(--text)]">
                CUI: {bp.vatPayer ? `RO${bp.cui}` : bp.cui}
                {bp.regCom ? ` · ${bp.regCom}` : ''}
              </p>
            )}
            {bp.description && (
              <p className="max-w-2xl leading-relaxed">{bp.description}</p>
            )}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-0.5 text-xs">
              {bp.schedule && (
                <p className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                  <Clock className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                  <span>
                    <strong className="font-semibold text-[var(--text)]">Program:</strong> {bp.schedule}
                  </span>
                </p>
              )}
              {businessWebsite && (
                <a
                  href={businessWebsite}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="inline-flex min-h-[36px] items-center gap-1.5 font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>Website firmă</span>
                </a>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Clean underlined tabs */}
      <div
        role="tablist"
        aria-label="Secțiuni profil vânzător"
        className="flex items-center gap-6 border-b border-[var(--border)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'listings'}
          onClick={() => setActiveTab('listings')}
          className={`relative -mb-px inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap border-b-2 pb-2.5 pt-2 text-sm font-semibold transition ${
            activeTab === 'listings'
              ? 'border-[var(--text)] text-[var(--text)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          <span>Anunțuri active</span>
          <span className="tabular-nums text-[var(--text-muted)]">({sellerListings.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'reviews'}
          onClick={() => setActiveTab('reviews')}
          className={`relative -mb-px inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap border-b-2 pb-2.5 pt-2 text-sm font-semibold transition ${
            activeTab === 'reviews'
              ? 'border-[var(--text)] text-[var(--text)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          <span>Recenzii</span>
          <span className="tabular-nums text-[var(--text-muted)]">({sellerReviews.length})</span>
        </button>
      </div>

      {activeTab === 'listings' ? (
        <section className="mt-5">
          {sellerListings.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--text-muted)]">
              Nu există anunțuri active în acest moment.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-x-[14px] gap-y-5 lg:grid-cols-4 lg:gap-x-[18px] lg:gap-y-7 xl:grid-cols-5">
              {sellerListings.map((item) => (
                <ListingCard key={item.id} listing={item} />
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="mt-5">
          {(stats.asSellerCount > 0 || stats.asBuyerCount > 0) && (
            <div className="mb-4 flex flex-wrap gap-3 text-xs text-[var(--text-muted)]">
              {stats.asSellerAvg !== null && (
                <span>
                  Ca vânzător:{' '}
                  <strong className="font-semibold text-[var(--text)]">
                    {formatScore10(stats.asSellerAvg)} / 10
                  </strong>{' '}
                  ({stats.asSellerCount})
                </span>
              )}
              {stats.asBuyerAvg !== null && (
                <span>
                  Ca cumpărător:{' '}
                  <strong className="font-semibold text-[var(--text)]">
                    {formatScore10(stats.asBuyerAvg)} / 10
                  </strong>{' '}
                  ({stats.asBuyerCount})
                </span>
              )}
            </div>
          )}

          {sellerReviews.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--text-muted)]">
              Acest utilizator nu are încă recenzii publicate. Evaluările se acordă exclusiv după
              tranzacții reale marcate ca vândute.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {sellerReviews.map((rev) => {
                const roleBadge = rev.reviewer_role === 'buyer' ? 'Ca vânzător' : 'Ca cumpărător';
                const reviewer = getUserById(rev.reviewer_id);
                return (
                  <div key={rev.id} className="py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-heading text-sm font-semibold text-[var(--text)]">
                            {rev.reviewer_name || reviewer?.name || 'Utilizator Zoona'}
                          </p>
                          <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                            {roleBadge}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {rev.listing_title || 'Tranzacție Zoona'} ·{' '}
                          {formatRelativeTimeRo(rev.created_at)}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold tabular-nums text-[var(--text)]">
                        <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                        {formatScore10(rev.overall_score)} / 10
                      </span>
                    </div>

                    {rev.comment && (
                      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-muted)]">
                        {rev.comment}
                      </p>
                    )}

                    {rev.reply_text && (
                      <div className="mt-3 border-l-2 border-[#2563EB] pl-3 text-xs dark:border-[#60A5FA]">
                        <p className="font-semibold text-[var(--text)]">
                          Răspunsul lui {displayName}
                        </p>
                        <p className="mt-0.5 text-[var(--text-muted)]">{rev.reply_text}</p>
                      </div>
                    )}

                    {isOwnProfile && !rev.reply_text && replyOpenId === rev.id && (
                      <div className="mt-3 max-w-xl space-y-2">
                        <textarea
                          rows={2}
                          maxLength={400}
                          value={replyDrafts[rev.id] || ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                          }
                          placeholder="Scrie un răspuns public (max 400 caractere)..."
                          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base text-[var(--text)]"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleReplySubmit(rev.id)}
                            className="min-h-[44px] rounded-full bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                          >
                            Publică răspunsul
                          </button>
                          <button
                            type="button"
                            onClick={() => setReplyOpenId(null)}
                            className="min-h-[44px] rounded-full border border-[var(--border)] px-4 py-2 text-xs font-medium text-[var(--text-muted)]"
                          >
                            Anulează
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="mt-2 flex items-center justify-between">
                      {isOwnProfile && !rev.reply_text ? (
                        <button
                          type="button"
                          onClick={() => setReplyOpenId(rev.id)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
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
                        className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--danger)]"
                      >
                        <Flag className="h-3 w-3" />
                        Raportează
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
