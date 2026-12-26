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
    const users = await Promise.all(
      snaps
        .filter((snap) => snap.exists)
        .map(async (snap) => {
          const profile = { ...(snap.data() as UserProfile), id: snap.id };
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
