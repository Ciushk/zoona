import { safeWebsiteUrl } from './business-account';
import type { Listing, UserProfile } from './types';

const PREFIX = 'zoona_publish_last_website_';

export function normalizeListingWebsite(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  if (raw.length > 2048) return null;
  return safeWebsiteUrl(raw);
}

export function rememberListingWebsite(userId: string, website: string): void {
  try {
    const safe = normalizeListingWebsite(website);
    if (safe) localStorage.setItem(PREFIX + userId, safe);
  } catch {
    // ignore storage errors
  }
}

export function resolveListingWebsite(
  user: UserProfile | null | undefined,
  listings: Listing[]
): string {
  if (!user) return '';
  const profile = normalizeListingWebsite(user.businessProfile?.website);
  if (profile) return profile;

  let latest = '';
  let latestDate = '';
  for (const listing of listings) {
    if (listing.user_id !== user.id) continue;
    if (!(listing.sellerType === 'business' || (!listing.sellerType && listing.seller_type === 'firma'))) continue;
    const site = normalizeListingWebsite(listing.website);
    if (!site) continue;
    const date = listing.created_at || '';
    if (!latest || date > latestDate) {
      latest = site;
      latestDate = date;
    }
  }
  if (latest) return latest;

  try {
    return normalizeListingWebsite(localStorage.getItem(PREFIX + user.id)) || '';
  } catch {
    return '';
  }
}

export function websiteDomain(safeUrl: string): string {
  try {
    const url = new URL(safeUrl);
    return url.host.replace(/\/+$/, '');
  } catch {
    return '';
  }
}
