import { NextResponse } from 'next/server';
import { verifyAdminBotRequest } from '@/lib/admin-bot-auth';
import { getAdminDb } from '@/lib/firebase-admin';

interface NormalizedBotReport {
  id: string;
  collection: 'reports' | 'userReports';
  listingId: string | null;
  target: string | null;
  reason: string;
  details: string;
  reporter: {
    id: string | null;
    name: string;
    email: string | null;
  };
  status: string;
  createdAt: string;
}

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
  const statusParam = (searchParams.get('status') || 'open').trim();
  const rawLimit = parseInt(searchParams.get('limit') || '50', 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 50;

  let dsaQuery: FirebaseFirestore.Query = adminDb.collection('reports');
  let userRepQuery: FirebaseFirestore.Query = adminDb.collection('userReports');
  if (statusParam && statusParam !== 'all') {
    dsaQuery = dsaQuery.where('status', '==', statusParam);
    userRepQuery = userRepQuery.where('status', '==', statusParam);
  }

  const [dsaSnap, userRepSnap] = await Promise.all([
    dsaQuery.limit(limit).get(),
    userRepQuery.limit(limit).get(),
  ]);

  const dsaItems: NormalizedBotReport[] = dsaSnap.docs.map((d) => {
    const r = d.data() as Record<string, unknown>;
    return {
      id: String(r.id || d.id),
      collection: 'reports',
      listingId: (r.listingId || r.listing_id || null) as string | null,
      target: (r.target || null) as string | null,
      reason: String(r.reason || ''),
      details: String(r.details || ''),
      reporter: {
        id: (r.reporter_id || null) as string | null,
        name: String(r.reporterName || ''),
        email: (r.reporterEmail || null) as string | null,
      },
      status: String(r.status || 'open'),
      createdAt: String(r.createdAt || r.created_at || ''),
    };
  });

  const userRepItems: NormalizedBotReport[] = userRepSnap.docs.map((d) => {
    const r = d.data() as Record<string, unknown>;
    return {
      id: String(r.id || d.id),
      collection: 'userReports',
      listingId: (r.listingId || null) as string | null,
      target: r.reportedUserId ? `user:${String(r.reportedUserId)}` : null,
      reason: String(r.reason || ''),
      details: String(r.details || ''),
      reporter: {
        id: (r.reporterId || null) as string | null,
        name: String(r.reporterName || ''),
        email: (r.reporterEmail || null) as string | null,
      },
      status: String(r.status || 'open'),
      createdAt: String(r.createdAt || ''),
    };
  });

  const items = [...dsaItems, ...userRepItems]
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    .slice(0, limit);

  return NextResponse.json({
    ok: true,
    count: items.length,
    items,
  });
}
