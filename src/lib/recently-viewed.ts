const RECENTLY_VIEWED_KEY = 'zoona_recently_viewed';
const MAX_RECENTLY_VIEWED = 10;

export function getRecentlyViewedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENTLY_VIEWED_KEY);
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

export function recordRecentlyViewed(listingId: string): void {
  const cleanId = listingId.trim();
  if (!cleanId || typeof window === 'undefined') return;
  try {
    const prev = getRecentlyViewedIds();
    const next = [cleanId, ...prev.filter((id) => id !== cleanId)].slice(
      0,
      MAX_RECENTLY_VIEWED
    );
    window.localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors (private mode / quota)
  }
}
