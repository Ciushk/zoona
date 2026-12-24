import { NextResponse } from 'next/server';
import type { AdCampaign, AdDailyStat } from '@/lib/ads';
import { verifyUserRequest } from '@/lib/ads-server';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const user = await verifyUserRequest(req);
  if (!user) {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ campaigns: [], dailyStats: [] });
  }

  const { searchParams } = new URL(req.url);
  const days = Math.max(7, Math.min(90, Number(searchParams.get('days')) || 30));

  try {
    const snap = await adminDb
      .collection('ad_campaigns')
      .where('userId', '==', user.uid)
      .limit(100)
      .get();

    const campaigns = snap.docs
      .map((d) => ({ ...(d.data() as Omit<AdCampaign, 'id'>), id: d.id }))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const campaignIds = campaigns.map((c) => c.id);
    const dailyStats: AdDailyStat[] = [];

    // Firestore 'in' supports up to 30 IDs per chunk
    for (let i = 0; i < campaignIds.length; i += 30) {
      const chunk = campaignIds.slice(i, i + 30);
      const statsSnap = await adminDb
        .collection('ad_daily_stats')
        .where('campaignId', 'in', chunk)
        .get();

      for (const doc of statsSnap.docs) {
        const s = doc.data() as AdDailyStat;
        if (s.date >= cutoffDate) {
          dailyStats.push({ ...s, id: doc.id });
        }
      }
    }

    dailyStats.sort((a, b) => a.date.localeCompare(b.date));

    return NextResponse.json({ campaigns, dailyStats });
  } catch (err) {
    console.error('[ads/my-campaigns] error:', err);
    return NextResponse.json({ error: 'Eroare la încărcarea campaniilor.' }, { status: 500 });
  }
}
