import type { Listing, ListingStatus } from './types';

export const LISTING_LIFETIME_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export function computeExpiresAt(fromIso?: string, days = LISTING_LIFETIME_DAYS): string {
  const base = fromIso ? new Date(fromIso).getTime() : Date.now();
  const safeBase = Number.isNaN(base) ? Date.now() : base;
  return new Date(safeBase + days * DAY_MS).toISOString();
}

export function getListingExpiresAtMs(
  listing: Pick<Listing, 'expires_at' | 'created_at'>
): number {
  if (listing.expires_at) {
    const parsed = new Date(listing.expires_at).getTime();
    if (!Number.isNaN(parsed)) return parsed;
  }
  const createdMs = new Date(listing.created_at).getTime();
  const safeCreated = Number.isNaN(createdMs) ? Date.now() : createdMs;
  return safeCreated + LISTING_LIFETIME_DAYS * DAY_MS;
}

export function getEffectiveListingStatus(
  listing: Pick<Listing, 'status' | 'expires_at' | 'created_at'>,
  nowMs = Date.now()
): ListingStatus {
  if (listing.status === 'active') {
    if (getListingExpiresAtMs(listing) <= nowMs) {
      return 'expired';
    }
    return 'active';
  }
  return listing.status;
}

export function getDaysRemaining(
  listing: Pick<Listing, 'status' | 'expires_at' | 'created_at'>,
  nowMs = Date.now()
): number {
  if (getEffectiveListingStatus(listing, nowMs) !== 'active') return 0;
  const diff = getListingExpiresAtMs(listing) - nowMs;
  return Math.max(0, Math.ceil(diff / DAY_MS));
}

export function isListingPromoted(listing: Listing, nowMs = Date.now()): boolean {
  if (getEffectiveListingStatus(listing, nowMs) !== 'active') return false;
  if (listing.promotion_tier === 'bump') return isListingBumpActive(listing, nowMs);
  if (!listing.promoted_until || listing.promotion_tier === 'none') return false;
  return new Date(listing.promoted_until).getTime() > nowMs;
}

export function isListingBumpActive(listing: Listing, nowMs = Date.now()): boolean {
  if (getEffectiveListingStatus(listing, nowMs) !== 'active') return false;
  if (listing.promotion_tier !== 'bump') return false;
  if (listing.promoted_until) {
    const untilMs = new Date(listing.promoted_until).getTime();
    if (!Number.isNaN(untilMs)) return untilMs > nowMs;
  }
  const bumpedMs = new Date(listing.bumped_at).getTime();
  return !Number.isNaN(bumpedMs) && nowMs - bumpedMs < DAY_MS;
}

export function isListingTopBadge(listing: Listing, nowMs = Date.now()): boolean {
  if (!isListingPromoted(listing, nowMs)) return false;
  return listing.promotion_tier === 'pro_30d' || listing.promotion_tier === 'boost_14d';
}

export function isListingHomepagePromoted(listing: Listing, nowMs = Date.now()): boolean {
  if (getEffectiveListingStatus(listing, nowMs) !== 'active') return false;
  if (!listing.homepage_promoted_until) return false;
  return new Date(listing.homepage_promoted_until).getTime() > nowMs;
}
