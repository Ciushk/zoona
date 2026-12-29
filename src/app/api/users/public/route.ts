import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { toPublicSellerProfile } from '@/lib/public-profile';
import type { UserProfile } from '@/lib/types';

const CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
};

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawIds = searchParams.get('ids') || '';
  const ids = Array.from(
    new Set(
      rawIds
        .split(',')
        .map((id) => id.trim())
        .filter((id) => Boolean(id) && !id.includes('/'))
    )
  ).slice(0, 30);

  if (ids.length === 0) {
    return NextResponse.json({ users: [] }, { headers: CACHE_HEADERS });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ users: [] }, { headers: CACHE_HEADERS });
  }

  try {
    const refs = ids.map((id) => adminDb.collection('users').doc(id));
    const snaps = await adminDb.getAll(...refs);

    // Hydrate live published review aggregates per seller (Firestore rules prevent
    // buyers from updating another user's users/{id} doc, so users.rating_count can be 0).
    const reviewTotals = new Map<string, { sum: number; count: number }>();
    try {
      const chunks: string[][] = [];
      for (let i = 0; i < ids.length; i += 10) {
        chunks.push(ids.slice(i, i + 10));
      }
      const revSnaps = await Promise.all(
        chunks.map((chunk) =>
          adminDb
            .collection('reviews')
            .where('reviewee_id', 'in', chunk)
            .limit(200)
            .get()
            .catch(() => null)
        )
      );
      for (const rSnap of revSnaps) {
        if (!rSnap) continue;
        for (const docSnap of rSnap.docs) {
          const r = docSnap.data() as {
            reviewee_id?: string;
            is_published?: boolean;
            deleted_by_author_at?: string | null;
            overall_score?: number;
          };
          if (!r.reviewee_id || r.is_published !== true || r.deleted_by_author_at) continue;
          const score = typeof r.overall_score === 'number' ? r.overall_score : 0;
          if (score <= 0) continue;
          const prev = reviewTotals.get(r.reviewee_id) || { sum: 0, count: 0 };
          prev.sum += score;
          prev.count += 1;
          reviewTotals.set(r.reviewee_id, prev);
        }
      }
    } catch {
      // Non-fatal: fall back to stored user profile rating fields
    }

    const users = await Promise.all(
      snaps
        .filter((snap) => snap.exists)
        .map(async (snap) => {
          const profile = { ...(snap.data() as UserProfile), id: snap.id };
          const live = reviewTotals.get(snap.id);
          if (live && live.count > 0 && live.count >= (profile.rating_count || 0)) {
            profile.rating_count = live.count;
            profile.rating_avg = Math.round((live.sum / live.count) * 10) / 10;
          }
          if (!profile.name?.trim() || profile.name.trim() === 'Utilizator Zoona') {
            const authUser = await getAdminAuth()?.getUser(snap.id).catch(() => null);
            if (authUser?.displayName?.trim()) profile.name = authUser.displayName.trim();
          }
          return toPublicSellerProfile(profile);
        })
    );

    return NextResponse.json({ users }, { headers: CACHE_HEADERS });
  } catch (err) {
    console.error('[PublicUsers API] Error:', err);
    return NextResponse.json({ users: [] });
  }
}
