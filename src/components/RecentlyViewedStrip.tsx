'use client';
import { isListingPubliclyVisible } from '@/lib/listing-visibility';

import { PriceDisplay } from '@/components/PriceDisplay';
import React, { useCallback, useMemo, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Clock, MapPin } from 'lucide-react';
import { useMarketplace } from './MarketplaceProvider';
import { getEffectiveListingStatus } from '@/lib/listing-lifecycle';
import { getListingPriceDisplay } from '@/lib/diacritics';
import { Listing } from '@/lib/types';
import { recentlyViewedStorageKey } from '@/lib/recently-viewed';

interface RecentlyViewedStripProps {
  title?: string;
  className?: string;
  excludeId?: string;
}

const subscribeRecent = (onChange: () => void) => {
  window.addEventListener('storage', onChange);
  window.addEventListener('zoona:recently-viewed', onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener('zoona:recently-viewed', onChange);
  };
};
const getRecentRawServer = () => '[]';

export function RecentlyViewedStrip({
  title = 'Văzute recent',
  className = '',
  excludeId,
}: RecentlyViewedStripProps) {
  const { listings, currentUser, authResolved } = useMarketplace();
  const userId = currentUser?.id;
  const getRecentRawClient = useCallback(() => {
    if (!authResolved) return '[]';
    try {
      return window.localStorage.getItem(recentlyViewedStorageKey(userId)) || '[]';
    } catch {
      return '[]';
    }
  }, [userId, authResolved]);
  const recentRaw = useSyncExternalStore(
    subscribeRecent,
    getRecentRawClient,
    getRecentRawServer
  );
  const recentIds = useMemo(() => {
    try {
      const parsed = JSON.parse(recentRaw);
      return Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).slice(0, 10)
        : [];
    } catch {
      return [];
    }
  }, [recentRaw]);

  const items = useMemo(() => {
    if (recentIds.length === 0 || listings.length === 0) return [];
    const byId = new Map<string, Listing>();
    for (const item of listings) {
      if (isListingPubliclyVisible(item)) {
        byId.set(item.id, item);
      }
    }
    const ordered: Listing[] = [];
    for (const id of recentIds) {
      if (excludeId && id === excludeId) continue;
      const found = byId.get(id);
      if (found) ordered.push(found);
      if (ordered.length >= 10) break;
    }
    return ordered;
  }, [recentIds, listings, excludeId]);

  if (items.length === 0) return null;

  return (
    <section
      aria-label={title}
      className={`w-full max-w-full overflow-hidden ${className}`}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Clock className="h-4 w-4 text-[var(--primary)]" />
          <h2 className="font-heading text-sm font-bold text-[var(--text)] sm:text-base">
            {title}
          </h2>
        </div>
        <span className="text-xs font-medium text-[var(--text-subtle)]">
          {items.length} {items.length === 1 ? 'anunț' : 'anunțuri'}
        </span>
      </div>

      <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
        {items.map((item) => {
          const thumb =
            item.thumbnailUrl ||
            item.imageThumbs?.[0] ||
            item.images?.[0]?.thumbUrl ||
            item.images?.[0]?.url ||
            '';
          const priceDisplay = getListingPriceDisplay(item);
          return (
            <Link
              key={item.id}
              href={`/anunt/${item.slug}-${item.id}`}
              className="group flex w-[148px] shrink-0 flex-col sm:w-[164px]"
            >
              <div className="relative aspect-[4/5] w-full overflow-hidden rounded-[18px] bg-[#ECEEF2] dark:bg-[#111827]">
                {thumb ? (
                  <img
                    src={thumb}
                    alt={item.title}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs text-[var(--text-subtle)]">
                    Fără poză
                  </div>
                )}
              </div>
              <div className="flex flex-1 flex-col justify-between p-2.5">
                <p className="line-clamp-2 text-xs font-semibold leading-snug text-[var(--text)]">
                  {item.title}
                </p>
                <div className="mt-1.5">
                  {priceDisplay.kind === 'on_request' ? (
                    <PriceDisplay priceType="on_request" />
                  ) : (
                    <p className="truncate text-xs font-extrabold text-[var(--primary)]">
                      {priceDisplay.primary}
                    </p>
                  )}
                  {item.status === 'active' && typeof item.stock === 'number' && item.stock > 0 && (
                    <div className="mt-1 flex">
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                        {item.stock === 1 ? 'Ultima bucată' : 'În stoc: ' + item.stock + ' buc.'}
                      </span>
                    </div>
                  )}
                  {item.city && (
                    <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-[var(--text-subtle)]">
                      <MapPin className="h-2.5 w-2.5 shrink-0" />
                      <span className="truncate">{item.city}</span>
                    </p>
                  )}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
