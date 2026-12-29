import { getAdminDb } from './firebase-admin';
import { invalidateServerListingsCache } from './server-listings';

export type ListingsMetaAction =
  | 'published'
  | 'edited'
  | 'sold'
  | 'deleted'
  | 'paused'
  | 'republished'
  | 'approved'
  | 'rejected'
  | 'hidden';

// One small public signal per listing change; a failed signal must not fail the saved change.
export async function touchListingsMeta(
  latestListingId: string | null,
  action: ListingsMetaAction
): Promise<void> {
  invalidateServerListingsCache();
  try {
    const adminDb = getAdminDb();
    if (!adminDb) return;
    const previous = globalThis.__zoonaListingsLastTouched ?? 0;
    const updatedAt = Math.max(Date.now(), previous + 1);
    globalThis.__zoonaListingsLastTouched = updatedAt;
    await adminDb.collection('settings').doc('listings_meta').set({
      updatedAt,
      latestListingId,
      action,
    });
  } catch {
    console.warn('[listings-meta] Could not write feed signal');
  } finally {
    invalidateServerListingsCache();
  }
}
