import { NextResponse } from 'next/server';
import { verifyAdminBotRequest } from '@/lib/admin-bot-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import type { BusinessProfile, UserProfile } from '@/lib/types';

export const dynamic = 'force-dynamic';

type BusinessDoc = UserProfile & { businessProfile?: BusinessProfile };

function toBusinessItem(id: string, u: BusinessDoc) {
  const bp = u.businessProfile;
  return {
    uid: u.id || id,
    name: u.name || '',
    email: u.email || u.contactEmail || bp?.email || '',
    phone: bp?.phone || u.phone || '',
    accountType: u.accountType || 'individual',
    banned: Boolean(u.banned),
    created_at: u.created_at || '',
    cui: bp?.cui || '',
    companyName: bp?.companyName || '',
    regCom: bp?.regCom || '',
    address: bp?.address || '',
    county: bp?.county || '',
    city: bp?.city || '',
    vatPayer: Boolean(bp?.vatPayer),
    anafStatus: bp?.anafStatus || null,
    anafCheckedAt: bp?.anafCheckedAt || null,
    website: bp?.website || '',
    verificationStatus: bp?.verificationStatus || null,
    rejectionReason: bp?.rejectionReason || '',
    verifiedAt: bp?.verifiedAt || null,
    businessProfile: bp || null,
  };
}

// GET /api/admin/bot/businesses?status=pending|approved|verified|rejected|all&limit=50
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
  const statusParam = (searchParams.get('status') || 'all').trim().toLowerCase();
  const rawLimit = parseInt(searchParams.get('limit') || '50', 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 200) : 50;

  const statusMap: Record<string, string | null> = {
    all: null,
    pending: 'pending',
    approved: 'verified',
    verified: 'verified',
    rejected: 'rejected',
  };
  if (!(statusParam in statusMap)) {
    return NextResponse.json(
      { error: 'Invalid status. Use pending, approved, rejected or all.' },
      { status: 400 }
    );
  }
  const verificationStatus = statusMap[statusParam];

  let docs: FirebaseFirestore.QueryDocumentSnapshot[];
  if (verificationStatus) {
    const snap = await adminDb
      .collection('users')
      .where('businessProfile.verificationStatus', '==', verificationStatus)
      .limit(limit)
      .get();
    docs = snap.docs;
  } else {
    const snap = await adminDb
      .collection('users')
      .where('accountType', '==', 'business')
      .limit(Math.max(limit, 200))
      .get();
    docs = snap.docs.filter((d) => Boolean((d.data() as BusinessDoc).businessProfile)).slice(0, limit);
  }

  const items = docs
    .map((d) => toBusinessItem(d.id, d.data() as BusinessDoc))
    .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

  return NextResponse.json({
    ok: true,
    status: statusParam,
    count: items.length,
    items,
  });
}
