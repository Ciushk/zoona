'use client';

import React, { use } from 'react';
import Link from 'next/link';
import { BadgeCheck, Clock, MapPin, Star } from 'lucide-react';
import { formatMemberSinceRo, getInitials } from '@/lib/diacritics';
import { ListingCard } from '@/components/ListingCard';
import { useMarketplace } from '@/components/MarketplaceProvider';

export default function SellerProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { getUserById, listings, reviews } = useMarketplace();
  const seller = getUserById(id);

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
  const sellerReviews = reviews.filter((r) => r.seller_id === seller.id);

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
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--warning-bg)] px-2.5 py-1 font-bold text-[#B45309]">
                <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                {seller.rating_avg.toFixed(1)} ({seller.rating_count} recenzii)
              </span>
              {seller.phone_verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success-bg)] px-2.5 py-1 font-semibold text-[#047857]">
                  <BadgeCheck className="h-3.5 w-3.5 text-[var(--success)]" />
                  Telefon verificat
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-1 font-medium text-[var(--text-muted)]">
                <Clock className="h-3.5 w-3.5" />
                Răspunde în ~{seller.avg_response_minutes} min
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-1 font-medium text-[var(--text-muted)]">
                <MapPin className="h-3.5 w-3.5 text-[var(--primary)]" />
                {seller.city}
              </span>
            </div>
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
        <h2 className="mb-3.5 font-heading text-lg font-bold text-[var(--text)]">
          Recenzii de la cumpărători ({sellerReviews.length})
        </h2>
        {sellerReviews.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">Acest vânzător nu are încă recenzii scrise.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {sellerReviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
              >
                <div className="flex items-center justify-between">
                  <p className="font-heading text-sm font-bold text-[var(--text)]">
                    {rev.author_name}
                  </p>
                  <div className="flex items-center gap-0.5 text-[#F59E0B]">
                    {Array.from({ length: rev.rating }).map((_, i) => (
                      <Star key={i} className="h-3.5 w-3.5 fill-[#F59E0B]" />
                    ))}
                  </div>
                </div>
                <p className="mt-2 text-sm text-[var(--text-muted)]">{rev.comment}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
