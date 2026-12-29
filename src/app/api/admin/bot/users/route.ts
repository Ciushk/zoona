import { NextResponse } from 'next/server';
import { verifyAdminBotRequest } from '@/lib/admin-bot-auth';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import type { BusinessProfile, UserProfile } from '@/lib/types';

export const dynamic = 'force-dynamic';

type UserDoc = UserProfile & { businessProfile?: BusinessProfile };

function normalize(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

// GET /api/admin/bot/users?q=&role=&banned=true|false&limit=50
export async function GET(req: Request) {
  const authResult = verifyAdminBotRequest(req);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firebase Admin unavailable.' }, { status: 500 });
  }

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') || '').trim();
  const roleParam = (searchParams.get('role') || '').trim().toLowerCase();
  const bannedParam = (searchParams.get('banned') || '').trim().toLowerCase();
  const rawLimit = parseInt(searchParams.get('limit') || '50', 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 200) : 50;

  if (bannedParam && bannedParam !== 'true' && bannedParam !== 'false') {
    return NextResponse.json({ error: 'banned must be true or false.' }, { status: 400 });
  }

  const found = new Map<string, UserDoc>();

  // Exact lookups first (uid, email) so a precise search always finds the account.
  if (q) {
    const byId = await adminDb.collection('users').doc(q).get().catch(() => null);
    if (byId?.exists) found.set(byId.id, byId.data() as UserDoc);

    if (q.includes('@')) {
      const emailSnap = await adminDb
        .collection('users')
        .where('email', '==', q.toLowerCase())
        .limit(5)
        .get()
        .catch(() => null);
      emailSnap?.docs.forEach((d) => found.set(d.id, d.data() as UserDoc));

      const adminAuth = getAdminAuth();
      const authUser = adminAuth ? await adminAuth.getUserByEmail(q.toLowerCase()).catch(() => null) : null;
      if (authUser && !found.has(authUser.uid)) {
        const snap = await adminDb.collection('users').doc(authUser.uid).get();
        if (snap.exists) found.set(snap.id, snap.data() as UserDoc);
      }
    }
  }

  // Scan recent users (bounded) and filter in memory for substring matches.
  const scanSnap = await adminDb
    .collection('users')
    .orderBy('created_at', 'desc')
    .limit(1000)
    .get()
    .catch(() => adminDb.collection('users').limit(1000).get());
  scanSnap.docs.forEach((d) => {
    if (!found.has(d.id)) found.set(d.id, d.data() as UserDoc);
  });

  const nq = normalize(q);
  const items = Array.from(found.entries())
    .map(([id, u]) => ({ id, u }))
    .filter(({ id, u }) => {
      if (nq) {
        const haystack = [
          id,
          u.id,
          u.name,
          u.email,
          u.contactEmail,
          u.phone,
          u.businessProfile?.companyName,
          u.businessProfile?.cui,
        ]
          .map(normalize)
          .join(' | ');
        if (!haystack.includes(nq)) return false;
      }
      if (roleParam && normalize(u.role || 'user') !== roleParam) return false;
      if (bannedParam) {
        const isBanned = Boolean(u.banned);
        if (bannedParam === 'true' ? !isBanned : isBanned) return false;
      }
      return true;
    })
    .sort(
      (a, b) => new Date(b.u.created_at || 0).getTime() - new Date(a.u.created_at || 0).getTime()
    )
    .slice(0, limit)
    .map(({ id, u }) => {
      const hasActiveTimedBlock =
        Boolean(u.suspendedUntil) && new Date(u.suspendedUntil!).getTime() > Date.now();
      const status: 'active' | 'suspended' | 'banned' = hasActiveTimedBlock
        ? 'suspended'
        : u.banned && !u.suspendedUntil
        ? 'banned'
        : u.chatSuspended
        ? 'suspended'
        : 'active';
      return {
        id: u.id || id,
        name: u.name || '',
        email: u.email || u.contactEmail || '',
        role: u.role || 'user',
        accountType: u.accountType || 'individual',
        status,
        banned: Boolean(u.banned),
        chatSuspended: Boolean(u.chatSuspended),
        suspendedUntil: u.suspendedUntil || null,
        suspendedReason: u.suspendedReason || null,
        businessVerificationStatus: u.businessProfile?.verificationStatus || null,
        companyName: u.businessProfile?.companyName || null,
        created_at: u.created_at || '',
      };
    });

  return NextResponse.json({
    ok: true,
    count: items.length,
    items,
  });
}
