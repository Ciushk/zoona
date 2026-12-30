'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Listing } from '@/lib/types';
import { auth } from '@/lib/firebase';
import { isListingPubliclyVisible } from '@/lib/listing-visibility';
import { useMarketplace } from './MarketplaceProvider';
import { ListingDetailClient } from './ListingDetailClient';

export function ListingDetailGate({
  listingId,
  initialListing,
}: {
  listingId: string;
  initialListing?: Listing;
}) {
  const router = useRouter();
  const { currentUser, getListingById } = useMarketplace();
  const contextListing = getListingById(listingId);
  const seen = useRef(false);
  const uid = currentUser?.id || '';
  const [privateResult, setPrivateResult] = useState<{
    uid: string;
    listingId: string;
    listing: Listing | null;
  } | null>(null);

  const contextRestricted =
    Boolean(contextListing) &&
    !isListingPubliclyVisible(contextListing, { allowInactive: true });

  useEffect(() => {
    if (!initialListing) return;
    if (contextListing && isListingPubliclyVisible(contextListing, { allowInactive: true })) {
      seen.current = true;
      return;
    }
    if (contextRestricted || seen.current) {
      seen.current = false;
      // The server decides whether the listing is still public. A listing can
      // also leave the client feed because the feed only holds recent listings.
      router.refresh();
    }
  }, [contextListing, contextRestricted, initialListing, router]);

  const publicVisible =
    Boolean(initialListing) &&
    isListingPubliclyVisible(initialListing, { allowInactive: true }) &&
    !contextRestricted;

  const restricted = !publicVisible;

  useEffect(() => {
    if (!restricted || !uid) return;
    let cancelled = false;
    void (async () => {
      try {
        const user = auth?.currentUser;
        if (!user || user.uid !== uid) return;
        const token = await user.getIdToken();
        const res = await fetch(
          '/api/listings/' + encodeURIComponent(listingId) + '/restricted',
          {
            headers: { Authorization: 'Bearer ' + token },
            cache: 'no-store',
          }
        );
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          listing?: Listing;
        };
        if (!cancelled) {
          setPrivateResult({
            uid,
            listingId,
            listing: res.ok && data.ok && data.listing ? data.listing : null,
          });
        }
      } catch {
        if (!cancelled) setPrivateResult({ uid, listingId, listing: null });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [restricted, uid, listingId]);

  if (!restricted && initialListing) {
    return <ListingDetailClient listingId={listingId} initialListing={initialListing} />;
  }

  if (
    privateResult &&
    uid &&
    privateResult.uid === uid &&
    privateResult.listingId === listingId &&
    privateResult.listing
  ) {
    return (
      <>
        <div
          role="status"
          className="mx-auto mt-4 max-w-6xl px-4"
        >
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
            Acest anunț este ascuns sau suspendat și nu este vizibil public. Îl poți vedea doar
            pentru că ești proprietarul anunțului sau administrator.
          </div>
        </div>
        <ListingDetailClient listingId={listingId} initialListing={privateResult.listing} />
      </>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 text-center">
      <h1 className="font-heading text-2xl font-extrabold text-[var(--text)]">
        Anunț indisponibil
      </h1>
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        Acest anunț nu mai este disponibil public.
      </p>
      <Link
        href="/anunturi"
        className="mt-6 inline-flex min-h-[44px] items-center rounded-xl bg-[var(--primary)] px-6 py-3 text-sm font-bold text-white"
      >
        Vezi alte anunțuri
      </Link>
    </div>
  );
}
