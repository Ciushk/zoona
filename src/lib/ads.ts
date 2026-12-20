import { collection, getDocs, query, where } from 'firebase/firestore';
import { normalizeRo } from './diacritics';
import { db } from './firebase';
import type { Listing } from './types';

export type AdsProvider = 'direct' | 'adsense' | 'hybrid';

export interface AdsConfig {
  enabled: boolean;
  provider: AdsProvider;
  frequency: number;
  adsenseClient: string;
  adsenseSlotGrid: string;
  adsenseSlotList: string;
}

const rawProvider = process.env.NEXT_PUBLIC_ADS_PROVIDER;
const resolvedProvider: AdsProvider =
  rawProvider === 'direct' || rawProvider === 'adsense' || rawProvider === 'hybrid'
    ? rawProvider
    : 'hybrid';

const parsedFrequency = Number(process.env.NEXT_PUBLIC_ADS_FREQUENCY);
const resolvedFrequency =
  Number.isFinite(parsedFrequency) && parsedFrequency >= 4
    ? Math.floor(parsedFrequency)
    : 8;

export const ADS_CONFIG: AdsConfig = {
  enabled: process.env.NEXT_PUBLIC_ADS_ENABLED === 'true',
  provider: resolvedProvider,
  frequency: resolvedFrequency,
  adsenseClient: process.env.NEXT_PUBLIC_ADSENSE_CLIENT || '',
  adsenseSlotGrid: process.env.NEXT_PUBLIC_ADSENSE_SLOT_GRID || '',
  adsenseSlotList: process.env.NEXT_PUBLIC_ADSENSE_SLOT_LIST || '',
};

export interface AdPricingPackage {
  id: 'local_7d' | 'local_30d' | 'category_7d' | 'category_30d' | 'all_7d' | 'all_30d';
  name: string;
  priceRon: number;
  scope: string;
  durationDays: number;
  description: string;
}

export const AD_PRICING_CATALOG: AdPricingPackage[] = [
  {
    id: 'local_7d',
    name: 'Local 7 zile',
    priceRon: 149,
    scope: '1 județ + 1 categorie',
    durationDays: 7,
    description: '1 județ + 1 categorie, 7 zile',
  },
  {
    id: 'local_30d',
    name: 'Local 30 zile',
    priceRon: 399,
    scope: '1 județ + 1 categorie',
    durationDays: 30,
    description: '1 județ + 1 categorie, 30 zile',
  },
  {
    id: 'category_7d',
    name: 'Categorie Național 7 zile',
    priceRon: 299,
    scope: 'Național, 1 categorie',
    durationDays: 7,
    description: 'Național, 1 categorie, 7 zile',
  },
  {
    id: 'category_30d',
    name: 'Categorie Național 30 zile',
    priceRon: 799,
    scope: 'Național, 1 categorie',
    durationDays: 30,
    description: 'Național, 1 categorie, 30 zile',
  },
  {
    id: 'all_7d',
    name: 'Național Complet 7 zile',
    priceRon: 499,
    scope: 'Național, toate categoriile + Home',
    durationDays: 7,
    description: 'Național, toate categoriile + Home, 7 zile',
  },
  {
    id: 'all_30d',
    name: 'Național Complet 30 zile',
    priceRon: 1299,
    scope: 'Național, toate categoriile + Home',
    durationDays: 30,
    description: 'Național, toate categoriile + Home, 30 zile',
  },
];

export type FirestoreTimestampLike =
  | string
  | number
  | Date
  | { seconds: number; nanoseconds?: number; toDate?: () => Date };

export interface SponsoredAd {
  id: string;
  active: boolean;
  title: string;
  subtitle?: string;
  priceLabel?: string;
  ctaLabel: string;
  targetUrl: string;
  imageUrl: string;
  advertiserName: string;
  categories: string[];
  counties: string[];
  startsAt: FirestoreTimestampLike;
  endsAt: FirestoreTimestampLike;
  impressions: number;
  clicks: number;
}

function toEpochMs(val: FirestoreTimestampLike | undefined | null): number | null {
  if (!val) return null;
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const ms = Date.parse(val);
    return Number.isNaN(ms) ? null : ms;
  }
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'object') {
    if (typeof val.toDate === 'function') return val.toDate().getTime();
    if (typeof val.seconds === 'number') return val.seconds * 1000;
  }
  return null;
}

export function hasMarketingConsent(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem('zoona_cookie_consent_v1');
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { marketing?: boolean };
    return Boolean(parsed.marketing);
  } catch {
    return false;
  }
}

export type FeedItem =
  | { kind: 'listing'; listing: Listing }
  | { kind: 'ad'; slotIndex: number; key: string };

/**
 * Intercalează sloturi de reclamă la fiecare `frequency` anunțuri (niciodată pe pozițiile 1–4).
 * Când `NEXT_PUBLIC_ADS_ENABLED !== "true"`, returnează lista nemodificată.
 */
export function interleaveAds(
  listings: Listing[],
  frequency: number = ADS_CONFIG.frequency
): FeedItem[] {
  if (!ADS_CONFIG.enabled) {
    return listings.map((listing) => ({ kind: 'listing', listing }));
  }

  const safeFrequency = Math.max(4, Math.floor(frequency || 8));
  const result: FeedItem[] = [];
  let slotIndex = 0;

  listings.forEach((listing, idx) => {
    result.push({ kind: 'listing', listing });
    const countSoFar = idx + 1;
    // Never insert on positions 1-4; insert after every `safeFrequency` listings
    if (countSoFar >= 4 && countSoFar % safeFrequency === 0 && idx < listings.length - 1) {
      result.push({
        kind: 'ad',
        slotIndex,
        key: `infeed-ad-${slotIndex}`,
      });
      slotIndex += 1;
    }
  });

  return result;
}

export async function fetchActiveSponsoredAds(options?: {
  categorySlug?: string;
  county?: string;
}): Promise<SponsoredAd[]> {
  if (!ADS_CONFIG.enabled || !db) return [];

  try {
    const q = query(collection(db, 'sponsored_ads'), where('active', '==', true));
    const snap = await getDocs(q);
    const now = Date.now();
    const targetCat = options?.categorySlug || '';
    const targetCounty = options?.county ? normalizeRo(options.county) : '';

    return snap.docs
      .map((d) => ({ ...(d.data() as Omit<SponsoredAd, 'id'>), id: d.id }))
      .filter((ad) => {
        const startMs = toEpochMs(ad.startsAt);
        const endMs = toEpochMs(ad.endsAt);
        if (startMs !== null && now < startMs) return false;
        if (endMs !== null && now > endMs) return false;

        if (targetCat && Array.isArray(ad.categories) && ad.categories.length > 0) {
          const catMatch =
            ad.categories.includes('all') || ad.categories.includes(targetCat);
          if (!catMatch) return false;
        }

        if (targetCounty && Array.isArray(ad.counties) && ad.counties.length > 0) {
          const countyMatch = ad.counties.some(
            (c) => c === 'all' || normalizeRo(c) === targetCounty
          );
          if (!countyMatch) return false;
        }

        return true;
      });
  } catch {
    return [];
  }
}
