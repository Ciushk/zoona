import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { toPublicSellerProfile } from '@/lib/public-profile';
import type { UserProfile } from '@/lib/types';

export async function GET() {
  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ users: [] });
  }

  try {
    const snap = await adminDb.collection('users').get();
    const users = snap.docs.map((d) => toPublicSellerProfile(d.data() as UserProfile));
    return NextResponse.json(
      { users },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
        },
      }
    );
  } catch (err) {
    console.error('[PublicUsers API] Error:', err);
    return NextResponse.json({ users: [] });
  }
}
