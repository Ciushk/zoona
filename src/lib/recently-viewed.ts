const RECENTLY_VIEWED_PREFIX = 'zoona_recently_viewed_';
const MAX_RECENTLY_VIEWED = 10;

export function recentlyViewedStorageKey(userId?: string | null): string {
  const scope = userId && userId.trim() ? userId.trim() : 'guest';
  return `${RECENTLY_VIEWED_PREFIX}${scope}`;
}

export function getRecentlyViewedIds(userId?: string | null): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(recentlyViewedStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      .slice(0, MAX_RECENTLY_VIEWED);
  } catch {
    return [];
  }
}

export function recordRecentlyViewed(listingId: string, userId?: string | null): void {
  const cleanId = listingId.trim();
  if (!cleanId || typeof window === 'undefined') return;
  try {
    const prev = getRecentlyViewedIds(userId);
    const next = [cleanId, ...prev.filter((id) => id !== cleanId)].slice(
      0,
      MAX_RECENTLY_VIEWED
    );
    window.localStorage.setItem(recentlyViewedStorageKey(userId), JSON.stringify(next));
    // The legacy shared history cannot be attributed to a specific account.
    window.localStorage.removeItem('zoona_recently_viewed');
    window.dispatchEvent(new Event('zoona:recently-viewed'));
  } catch {
    // ignore storage errors (private mode / quota)
  }
}
