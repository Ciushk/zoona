'use client';
import { isListingPubliclyVisible } from '@/lib/listing-visibility';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Globe,
  MapPin,
  Phone,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { fetchReviewsForUser, fetchUsersByIds } from '@/lib/firestore-service';
import { getEffectiveListingStatus } from '@/lib/listing-lifecycle';
import { isBusinessUser, isVerifiedBusinessUser, safeWebsiteUrl } from '@/lib/business-account';
import type { Review, UserProfile } from '@/lib/types';
import { ListingCard } from './ListingCard';
import { useMarketplace } from './MarketplaceProvider';

interface SellerPublicProfileClientProps {
  sellerId: string;
  initialSeller?: UserProfile | null;
}

export function SellerPublicProfileClient({
  sellerId,
  initialSeller,
}: SellerPublicProfileClientProps) {
  const { getUserById, listings, reviews } = useMarketplace();
  const [fetchedSeller, setFetchedSeller] = useState<UserProfile | null>(null);
  const [fetchedReviews, setFetchedReviews] = useState<Review[] | null>(null);

  const cachedSeller = getUserById(sellerId) || initialSeller;

  useEffect(() => {
    if (!sellerId) return;
    let active = true;
    if (!cachedSeller) {
      fetchUsersByIds([sellerId])
        .then((users) => {
          if (active && users[0]) setFetchedSeller(users[0]);
        })
        .catch(() => {});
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

  const activeListings = useMemo(() => {
    return listings.filter(
      (l) =>
        l.user_id === sellerId &&
        isListingPubliclyVisible(l) &&
        !l.hideSellerProfile
    );
  }, [listings, sellerId]);

  const activeJobs = useMemo(
    () => activeListings.filter((l) => l.category_id === 'locuri-de-munca'),
    [activeListings]
  );

  const otherActiveListings = useMemo(
    () => activeListings.filter((l) => l.category_id !== 'locuri-de-munca'),
    [activeListings]
  );

  const sellerReviews = useMemo(() => {
    const map = new Map<string, Review>();
    reviews.forEach((r) => map.set(r.id, r));
    (fetchedReviews || []).forEach((r) => map.set(r.id, r));
    const source = Array.from(map.values());
    return source.filter(
      (r) =>
        r.reviewee_id === sellerId &&
        r.is_published &&
        !r.deleted_by_author_at
    );
  }, [fetchedReviews, reviews, sellerId]);

  if (!seller) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center">
        <h1 className="font-heading text-xl font-bold text-[var(--text)]">
          Profilul nu a fost găsit
        </h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Acest profil nu există sau nu mai este disponibil.
        </p>
        <Link
          href="/anunturi"
          className="mt-5 inline-flex rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white"
        >
          Explorează anunțurile
        </Link>
      </div>
    );
  }

  const isBusiness = isBusinessUser(seller) && Boolean(seller.businessProfile);
  const bp = seller.businessProfile;
  const isVerifiedBiz = isBusiness && isVerifiedBusinessUser(seller);
  const businessWebsite = isBusiness ? safeWebsiteUrl(bp?.website) : null;
  const displayName = isBusiness && bp ? bp.companyName : seller.name;
  const avatarSrc = isBusiness && bp?.logoUrl ? bp.logoUrl : seller.avatar_url;

  const publicLocation = (() => {
    if (!isBusiness) {
      if (seller.savedAddress?.city || seller.savedAddress?.county) {
        return [seller.savedAddress.city, seller.savedAddress.county].filter(Boolean).join(', ');
      }
      const hasStaleDefault =
        seller.city === 'Constanța' &&
        seller.county === 'Constanța' &&
        (activeListings.length === 0 || activeListings.every((l) => l.city !== 'Constanța'));
      if (seller.city && seller.county && !hasStaleDefault) {
        return seller.city.toLowerCase() === seller.county.toLowerCase()
          ? seller.city
          : `${seller.city}, ${seller.county}`;
      }
      if (activeListings.length > 0) {
        const counts = new Map<string, { city: string; county: string; count: number }>();
        for (const item of activeListings) {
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
    }
    const city = bp?.city?.trim() || (seller.city !== 'Constanța' ? seller.city?.trim() : '');
    const county = bp?.county?.trim() || (seller.county !== 'Constanța' ? seller.county?.trim() : '');
    if (city && county) {
      return city.toLowerCase() === county.toLowerCase() ? city : `${city}, ${county}`;
    }
    if (county) return county;
    if (city) return city;
    if (bp?.address) {
      return bp.address
        .replace(/,?\s*\b(bl\.?|bloc|sc\.?|scara|et\.?|etaj|ap\.?|apartament)\b[^,]*/gi, '')
        .replace(/,\s*,+/g, ',')
        .replace(/^,\s*|,\s*$/g, '')
        .trim();
    }
    return '';
  })();

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-3 py-5 sm:px-6 sm:py-8">
      {/* Seller / Business Header Card */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="h-16 w-16 shrink-0 rounded-2xl border border-[var(--border)] object-cover sm:h-20 sm:w-20"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[var(--primary-soft)] font-heading text-2xl font-extrabold text-[var(--primary)] sm:h-20 sm:w-20">
                {isBusiness ? (
                  <Building2 className="h-8 w-8" />
                ) : (
                  displayName.slice(0, 1).toUpperCase()
                )}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-heading text-xl font-extrabold text-[var(--text)] sm:text-2xl">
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

              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-muted)]">
                {publicLocation && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[var(--primary)]" />
                    {publicLocation}
                  </span>
                )}
                {isBusiness && bp?.cui && (
                  <span className="font-semibold text-[var(--text)]">
                    CUI: {bp.vatPayer ? `RO${bp.cui}` : bp.cui}
                    {bp.regCom ? ` · ${bp.regCom}` : ''}
                  </span>
                )}
                {seller.rating_count > 0 ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--text)]">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {seller.rating_avg.toFixed(1).replace('.', ',')} / 10 ({seller.rating_count}{' '}
                    evaluări)
                  </span>
                ) : !isBusiness ? (
                  <span>Momentan fără evaluare</span>
                ) : null}
              </div>

              {isBusiness && bp?.description && (
                <p className="mt-3 max-w-2xl text-sm text-[var(--text-muted)]">{bp.description}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 sm:flex-col sm:items-end">
            {(bp?.phone || seller.phone) && (
              <a
                href={`tel:${(bp?.phone || seller.phone).replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)]"
              >
                <Phone className="h-3.5 w-3.5" />
                <span>{bp?.phone || seller.phone}</span>
              </a>
            )}
            {businessWebsite && (
              <a
                href={businessWebsite}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] hover:border-[var(--primary)]"
              >
                <Globe className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>Website firmă</span>
              </a>
            )}
          </div>
        </div>

        {isBusiness && bp?.schedule && (
          <div className="mt-4 flex items-center gap-2 border-t border-[var(--border)] pt-3 text-xs text-[var(--text-muted)]">
            <Clock className="h-3.5 w-3.5 text-[var(--primary)]" />
            <span>
              <strong>Program:</strong> {bp.schedule}
            </span>
          </div>
        )}
      </section>

      {/* Active Jobs (dedicated section for business / employers) */}
      {activeJobs.length > 0 && (
        <section>
          <div className="mb-3.5 flex items-center gap-2">
            <Briefcase className="h-5 w-5 text-[var(--primary)]" />
            <h2 className="font-heading text-lg font-bold text-[var(--text)]">
              Joburi active ({activeJobs.length})
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {activeJobs.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        </section>
      )}

      {/* Other Active Listings (or empty state when neither jobs nor listings exist) */}
      {(otherActiveListings.length > 0 || activeListings.length === 0) && (
        <section>
          <h2 className="mb-3.5 font-heading text-lg font-bold text-[var(--text)]">
            {activeJobs.length > 0
              ? `Alte anunțuri active (${otherActiveListings.length})`
              : `Anunțuri active (${otherActiveListings.length})`}
          </h2>
          {otherActiveListings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--text-muted)]">
              {isBusiness
                ? 'Această firmă nu are anunțuri publice active momentan.'
                : 'Acest vânzător nu are anunțuri publice active momentan.'}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {otherActiveListings.map((item) => (
                <ListingCard key={item.id} listing={item} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Published Reviews */}
      {sellerReviews.length > 0 && (
        <section>
          <h2 className="mb-3 font-heading text-lg font-bold text-[var(--text)]">
            Evaluări primite ({sellerReviews.length})
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {sellerReviews.slice(0, 6).map((rev) => (
              <div
                key={rev.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text)]">
                    {rev.reviewer_name || 'Utilizator Zoona'}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    {rev.overall_score.toFixed(1).replace('.', ',')} / 10
                  </span>
                </div>
                {rev.comment && (
                  <p className="mt-2 text-xs text-[var(--text-muted)]">{rev.comment}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
