import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-auth';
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

export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin.isAdmin) {
    return NextResponse.json({ error: admin.error || 'Acces interzis.' }, { status: admin.status });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ campaigns: [] });
  }

  try {
    const snap = await adminDb.collection('ad_campaigns').limit(200).get();
    const campaigns = snap.docs
      .map((d) => ({ ...(d.data() as Omit<AdCampaign, 'id'>), id: d.id }))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    return NextResponse.json({ campaigns });
  } catch (err) {
    console.error('[admin/ads/campaigns] GET error:', err);
    return NextResponse.json({ error: 'Eroare la citirea campaniilor.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin.isAdmin) {
    return NextResponse.json({ error: admin.error || 'Acces interzis.' }, { status: admin.status });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firestore Admin indisponibil.' }, { status: 500 });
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
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const title = String(body.title || '').trim();
  const brandName = String(body.brandName || '').trim();
  const ctaValue = String(body.ctaValue || '').trim();

  if (!title || !brandName || !ctaValue) {
    return NextResponse.json(
      { error: 'Titlul, numele brandului și destinația CTA sunt obligatorii.' },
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

  const displayMode = normalizeAdDisplayMode(body.displayMode);
  const videoSource: AdVideoSource = body.videoSource === 'youtube' ? 'youtube' : 'upload';
  const videoUrl = String(body.videoUrl || '').trim();
  const youtubeUrl = String(body.youtubeUrl || '').trim();
  const youtubeVideoId = extractYoutubeVideoId(youtubeUrl || String(body.youtubeVideoId || '')) || '';
  const videoPosterUrl = String(body.videoPosterUrl || '').trim();
  if (displayMode === 'video') {
    if (videoSource === 'youtube' && !youtubeVideoId) {
      return NextResponse.json(
        { error: 'Link YouTube invalid (youtube.com/watch?v=..., youtu.be/..., youtube.com/shorts/...).' },
        { status: 400 }
      );
    }
    if (videoSource === 'upload' && !videoUrl) {
      return NextResponse.json(
        { error: 'Încarcă un videoclip MP4/WebM (max 8 MB) pentru modul Video.' },
        { status: 400 }
      );
    }
  }
  const bgStyle =
    body.bgStyle === 'accent' || body.bgStyle === 'dark' ? body.bgStyle : 'light';
  const rawCtaColor = typeof body.ctaColor === 'string' ? body.ctaColor.trim().toUpperCase() : '';
  const ctaColor = /^#[0-9A-F]{6}$/.test(rawCtaColor) ? rawCtaColor : '#1668F3';

  const campaign: AdCampaign = {
    id: campaignId,
    userId: admin.uid || 'admin',
    userEmail: admin.email || 'admin@zoona.ro',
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
    displayMode,
    title,
    subtitle: String(body.subtitle || '').trim(),
    brandName,
    badgeText: 'Sponsorizat',
    desktopImageUrl: String(body.desktopImageUrl || '').trim(),
    mobileImageUrl: String(body.mobileImageUrl || '').trim(),
    logoUrl: String(body.logoUrl || '').trim(),
    ...(displayMode === 'video'
      ? {
          videoSource,
          videoUrl: videoSource === 'upload' ? videoUrl : '',
          youtubeUrl: videoSource === 'youtube' ? youtubeUrl : '',
          youtubeVideoId: videoSource === 'youtube' ? youtubeVideoId : '',
          videoPosterUrl,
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
      contactName: admin.email || 'Admin Zoona',
      contactEmail: admin.email || 'admin@zoona.ro',
      contactPhone: '',
    },
    stats: { impressions: 0, clicks: 0, spentEur: 0 },
    startsAt: validStart.toISOString(),
    endsAt: endsAtDate.toISOString(),
    reviewedAt: nowIso,
    reviewedBy: admin.email || 'admin',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await adminDb.collection('ad_campaigns').doc(campaignId).set(campaign);
  return NextResponse.json({ ok: true, campaign });
}
