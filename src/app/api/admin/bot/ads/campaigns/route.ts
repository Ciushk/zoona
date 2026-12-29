import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { writeAdminAuditLog } from '@/lib/admin-audit';
import { verifyAdminBotRequest } from '@/lib/admin-bot-auth';
import {
  extractYoutubeVideoId,
  normalizeAdDisplayMode,
  type AdVideoSource,
  AdBillingModel,
  AdCampaign,
  AdCtaType,
  AdDisplayMode,
  AdSlotId,
  AdTargetingScope,
} from '@/lib/ads';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

// Parity with GET /api/admin/ads/campaigns. Optional ?status= filters by campaign status.
export async function GET(req: Request) {
  const authResult = verifyAdminBotRequest(req);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ campaigns: [] });
  }

  const { searchParams } = new URL(req.url);
  const statusParam = (searchParams.get('status') || '').trim();

  try {
    const snap = await adminDb.collection('ad_campaigns').limit(200).get();
    const campaigns = snap.docs
      .map((d) => ({ ...(d.data() as Omit<AdCampaign, 'id'>), id: d.id }))
      .filter((c) => !statusParam || c.status === statusParam)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    return NextResponse.json({ ok: true, count: campaigns.length, campaigns });
  } catch (err) {
    console.error('[admin/bot/ads/campaigns] GET error:', err);
    return NextResponse.json({ error: 'Failed to read campaigns.' }, { status: 500 });
  }
}

// Parity with POST /api/admin/ads/campaigns (manual campaign creation).
export async function POST(req: Request) {
  const authResult = verifyAdminBotRequest(req);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firestore Admin unavailable.' }, { status: 500 });
  }

  let body: {
    slot?: unknown;
    displayMode?: unknown;
    targetingScope?: unknown;
    counties?: unknown;
    categories?: unknown;
    durationDays?: unknown;
    title?: unknown;
    subtitle?: unknown;
    brandName?: unknown;
    desktopImageUrl?: unknown;
    mobileImageUrl?: unknown;
    videoSource?: unknown;
    videoUrl?: unknown;
    youtubeUrl?: unknown;
    youtubeVideoId?: unknown;
    videoPosterUrl?: unknown;
    ctaType?: unknown;
    ctaValue?: unknown;
    ctaButtonText?: unknown;
    bgStyle?: unknown;
    ctaColor?: unknown;
    logoUrl?: unknown;
    companyName?: unknown;
    cui?: unknown;
    startsAt?: unknown;
    customPriceRon?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const title = String(body.title || '').trim();
  const brandName = String(body.brandName || '').trim();
  const ctaValue = String(body.ctaValue || '').trim();

  if (!title || !brandName || !ctaValue) {
    return NextResponse.json(
      { error: 'title, brandName and ctaValue are required.' },
      { status: 400 }
    );
  }

  const durationDays = Math.max(1, Math.min(365, Number(body.durationDays) || 30));
  const now = new Date();
  const startsAtDate =
    typeof body.startsAt === 'string' && body.startsAt.trim()
      ? new Date(body.startsAt)
      : now;
  const validStart = Number.isNaN(startsAtDate.getTime()) ? now : startsAtDate;
  const endsAtDate = new Date(validStart.getTime() + durationDays * 24 * 60 * 60 * 1000);
  const isFuture = validStart.getTime() > now.getTime() + 60_000;

  const customPrice = Math.max(0, Number(body.customPriceRon) || 0);
  const campaignId = `adc-man-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const nowIso = now.toISOString();

  const bgStyle =
    body.bgStyle === 'accent' || body.bgStyle === 'dark' ? body.bgStyle : 'light';
  const rawCtaColor = typeof body.ctaColor === 'string' ? body.ctaColor.trim().toUpperCase() : '';
  const ctaColor = /^#[0-9A-F]{6}$/.test(rawCtaColor) ? rawCtaColor : '#1668F3';

  const campaign: AdCampaign = {
    id: campaignId,
    userId: 'admin-bot',
    userEmail: 'admin-bot',
    slot: (body.slot as AdSlotId) || 'in_feed',
    billingModel: 'fixed' as AdBillingModel,
    targetingScope: (body.targetingScope as AdTargetingScope) || 'national',
    counties: Array.isArray(body.counties) && body.counties.length > 0
      ? body.counties.map(String)
      : ['all'],
    categories: Array.isArray(body.categories) && body.categories.length > 0
      ? body.categories.map(String)
      : ['all'],
    durationDays,
    bonusDays: 0,
    displayMode: normalizeAdDisplayMode(body.displayMode),
    title,
    subtitle: String(body.subtitle || '').trim(),
    brandName,
    badgeText: 'Sponsorizat',
    desktopImageUrl: String(body.desktopImageUrl || '').trim(),
    mobileImageUrl: String(body.mobileImageUrl || '').trim(),
    logoUrl: String(body.logoUrl || '').trim(),
    ...(normalizeAdDisplayMode(body.displayMode) === 'video'
      ? {
          videoSource: (body.videoSource === 'youtube' ? 'youtube' : 'upload') as AdVideoSource,
          videoUrl: String(body.videoUrl || '').trim(),
          youtubeUrl: String(body.youtubeUrl || '').trim(),
          youtubeVideoId:
            extractYoutubeVideoId(String(body.youtubeUrl || body.youtubeVideoId || '')) || '',
          videoPosterUrl: String(body.videoPosterUrl || '').trim(),
        }
      : {}),
    bgStyle,
    ctaColor,
    ctaType: (body.ctaType as AdCtaType) || 'site',
    ctaValue,
    ctaButtonText: String(body.ctaButtonText || '').trim(),
    currency: 'RON',
    subtotal: customPrice,
    autoDiscountAmount: 0,
    promoDiscountAmount: 0,
    finalTotal: customPrice,
    finalTotalRon: customPrice,
    finalTotalEur: Math.round((customPrice / 5) * 100) / 100,
    paymentMethod: 'admin_manual',
    status: isFuture ? 'scheduled' : 'active',
    billing: {
      companyName: String(body.companyName || brandName).trim(),
      cui: String(body.cui || 'MANUAL').trim(),
      contactName: 'Admin Zoona',
      contactEmail: 'admin-bot',
      contactPhone: '',
    },
    stats: { impressions: 0, clicks: 0, spentEur: 0 },
    startsAt: validStart.toISOString(),
    endsAt: endsAtDate.toISOString(),
    reviewedAt: nowIso,
    reviewedBy: 'admin-bot',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await adminDb.collection('ad_campaigns').doc(campaignId).set(campaign);

  const auditLogId = await writeAdminAuditLog(adminDb, {
    actor: 'admin-bot',
    action: 'ad_campaign.create',
    targetType: 'ad_campaign',
    targetId: campaignId,
    reason: 'Campanie creată manual de admin bot.',
    previousState: null,
    newState: { status: campaign.status, title, brandName, slot: campaign.slot },
    createdAt: nowIso,
  });

  return NextResponse.json({ ok: true, campaign, auditLogId });
}
