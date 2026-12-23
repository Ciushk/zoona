import { getAdminDb } from './firebase-admin';
import type { Listing } from './types';

const CACHE_TTL_MS = 20_000;

declare global {
  var __zoonaServerListingsCache:
    | { items: Listing[]; expiresAt: number }
    | undefined;
}

export async function getServerInitialListings(): Promise<Listing[]> {
  const now = Date.now();
  const cached = globalThis.__zoonaServerListingsCache;
  if (cached && cached.expiresAt > now) {
    return cached.items;
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return cached?.items ?? [];
  }

  try {
    const snap = await adminDb
      .collection('listings')
      .where('status', 'in', ['active', 'sold', 'expired', 'paused'])
      .orderBy('created_at', 'desc')
      .limit(250)
      .get();

    const items = snap.docs.map((d) => ({
      ...(d.data() as Listing),
      id: d.id,
    }));

    globalThis.__zoonaServerListingsCache = {
      items,
      expiresAt: now + CACHE_TTL_MS,
    };
    return items;
  } catch {
    return cached?.items ?? [];
  }
}
