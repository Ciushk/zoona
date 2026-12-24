import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-auth';
import {
  DEFAULT_TRAFFIC_ESTIMATES,
  type AdSlotId,
  type AdTrafficEstimateRange,
  type AdsGlobalConfig,
} from '@/lib/ads';
import { getAdsGlobalConfig, invalidateAdsConfigCache } from '@/lib/ads-server';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin.isAdmin) {
    return NextResponse.json({ error: admin.error || 'Acces interzis.' }, { status: admin.status });
  }

  const config = await getAdsGlobalConfig();
  return NextResponse.json({ config });
}

export async function PUT(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin.isAdmin) {
    return NextResponse.json({ error: admin.error || 'Acces interzis.' }, { status: admin.status });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firestore Admin indisponibil.' }, { status: 500 });
  }

  let body: Partial<AdsGlobalConfig>;
  try {
    body = (await req.json()) as Partial<AdsGlobalConfig>;
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const current = await getAdsGlobalConfig();
  const nextTraffic: Record<AdSlotId, AdTrafficEstimateRange> = {
    ...DEFAULT_TRAFFIC_ESTIMATES,
    ...current.trafficEstimates,
  };

  if (body.trafficEstimates && typeof body.trafficEstimates === 'object') {
    for (const key of Object.keys(DEFAULT_TRAFFIC_ESTIMATES) as AdSlotId[]) {
      const incoming = body.trafficEstimates[key];
      if (incoming) {
        nextTraffic[key] = {
          minImpressionsPerDay: Math.max(0, Number(incoming.minImpressionsPerDay) || 0),
          maxImpressionsPerDay: Math.max(0, Number(incoming.maxImpressionsPerDay) || 0),
          minClicksPerDay: Math.max(0, Number(incoming.minClicksPerDay) || 0),
          maxClicksPerDay: Math.max(0, Number(incoming.maxClicksPerDay) || 0),
        };
      }
    }
  }

  const nextConfig: AdsGlobalConfig = {
    adSlotsVisible:
      typeof body.adSlotsVisible === 'boolean'
        ? body.adSlotsVisible
        : current.adSlotsVisible,
    publicPageLinked:
      typeof body.publicPageLinked === 'boolean'
        ? body.publicPageLinked
        : current.publicPageLinked,
    adminPreviewOnly:
      typeof body.adminPreviewOnly === 'boolean'
        ? body.adminPreviewOnly
        : current.adminPreviewOnly,
    trafficEstimates: nextTraffic,
    updatedAt: new Date().toISOString(),
    updatedBy: admin.email || admin.uid || 'admin',
  };

  await adminDb.collection('settings').doc('ads_config').set(nextConfig, { merge: true });
  invalidateAdsConfigCache();

  return NextResponse.json({ ok: true, config: nextConfig });
}
