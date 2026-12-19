import { NextResponse } from 'next/server';
import { SEED_LISTINGS } from '@/lib/seed-data';
import { filterAndSortListings } from '@/lib/search';
import type { Currency, SortOption } from '@/lib/types';

/**
 * Endpoint căutare tolerantă la diacritice, pregătit pentru Meilisearch / Typesense.
 * Folosește fallback local (și PostgreSQL FTS în producție cu Supabase).
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const result = filterAndSortListings(SEED_LISTINGS, {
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
    engine: process.env.MEILISEARCH_HOST ? 'meilisearch_ready' : 'postgres_fallback_demo',
    ...result,
  });
}
