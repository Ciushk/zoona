import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { filterAndSortListings } from '@/lib/search';
import { SEED_LISTINGS } from '@/lib/seed-data';
import type { Currency, Listing, SortOption } from '@/lib/types';

/**
 * Endpoint căutare tolerantă la diacritice, alimentat din Firestore.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);

  let sourceListings: Listing[] = [];
  const adminDb = getAdminDb();
  if (adminDb) {
    try {
      const snap = await adminDb
        .collection('listings')
        .where('status', '==', 'active')
        .limit(500)
        .get();
      sourceListings = snap.docs.map((d) => d.data() as Listing);
    } catch {
      sourceListings = [];
    }
  } else {
    sourceListings = SEED_LISTINGS;
  }

  const result = filterAndSortListings(sourceListings, {
    q: searchParams.get('q') || undefined,
    category: searchParams.get('categorie') || undefined,
    city: searchParams.get('oras') || undefined,
    radiusKm: searchParams.get('raza') ? Number(searchParams.get('raza')) : -1,
    minPrice: searchParams.get('min') ? Number(searchParams.get('min')) : undefined,
    maxPrice: searchParams.get('max') ? Number(searchParams.get('max')) : undefined,
    currency: (searchParams.get('moneda') as Currency) || 'RON',
    productScope: (searchParams.get('scope') as 'all' | 'main' | 'accessory') || 'all',
    sort: (searchParams.get('sort') as SortOption) || 'relevanta',
  });

  return NextResponse.json({
    engine: process.env.MEILISEARCH_HOST ? 'meilisearch_ready' : 'firestore',
    ...result,
  });
}
