import { NextResponse } from 'next/server';
import { writeAdminAuditLog } from '@/lib/admin-audit';
import { verifyAdminBotRequest } from '@/lib/admin-bot-auth';
import {
  DEFAULT_TRAFFIC_ESTIMATES,
  type AdSlotId,
  type AdTrafficEstimateRange,
  type AdsGlobalConfig,
} from '@/lib/ads';
import { getAdsGlobalConfig, invalidateAdsConfigCache } from '@/lib/ads-server';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

// Parity with /api/admin/ads/config: GET reads, PUT updates. PATCH and POST are accepted as aliases of PUT.

export async function GET(req: Request) {
  const authResult = verifyAdminBotRequest(req);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const config = await getAdsGlobalConfig();
  return NextResponse.json({ ok: true, config });
}

async function updateConfig(req: Request) {
  const authResult = verifyAdminBotRequest(req);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firestore Admin unavailable.' }, { status: 500 });
  }

  let body: Partial<AdsGlobalConfig>;
  try {
    body = (await req.json()) as Partial<AdsGlobalConfig>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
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
    updatedBy: 'admin-bot',
  };

  await adminDb.collection('settings').doc('ads_config').set(nextConfig, { merge: true });
  invalidateAdsConfigCache();

  const auditLogId = await writeAdminAuditLog(adminDb, {
    actor: 'admin-bot',
    action: 'ads_config.update',
    targetType: 'ads_config',
    targetId: 'ads_config',
    reason: 'Configurare reclame actualizată de admin bot.',
    previousState: {
      adSlotsVisible: current.adSlotsVisible,
      publicPageLinked: current.publicPageLinked,
      adminPreviewOnly: current.adminPreviewOnly,
    },
    newState: {
      adSlotsVisible: nextConfig.adSlotsVisible,
      publicPageLinked: nextConfig.publicPageLinked,
      adminPreviewOnly: nextConfig.adminPreviewOnly,
    },
    createdAt: nextConfig.updatedAt,
  });

  return NextResponse.json({ ok: true, config: nextConfig, auditLogId });
}

export async function PUT(req: Request) {
  return updateConfig(req);
}

export async function PATCH(req: Request) {
  return updateConfig(req);
}

export async function POST(req: Request) {
  return updateConfig(req);
}
