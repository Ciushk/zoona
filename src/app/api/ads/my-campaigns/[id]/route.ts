import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { extractYoutubeVideoId, type AdCampaign, type AdCtaType, type AdVideoSource } from '@/lib/ads';
import { verifyUserRequest } from '@/lib/ads-server';
import { getAdminDb } from '@/lib/firebase-admin';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await verifyUserRequest(req);
  if (!user) {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  }

  const { id } = await context.params;
  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Serviciu indisponibil.' }, { status: 500 });
  }

  const docRef = adminDb.collection('ad_campaigns').doc(id);
  const snap = await docRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: 'Campania nu există.' }, { status: 404 });
  }

  const existing = { ...(snap.data() as Omit<AdCampaign, 'id'>), id: snap.id };
  if (existing.userId !== user.uid) {
    return NextResponse.json({ error: 'Acces interzis.' }, { status: 403 });
  }

  let body: {
    action?: unknown;
    title?: unknown;
    subtitle?: unknown;
    brandName?: unknown;
    desktopImageUrl?: unknown;
    mobileImageUrl?: unknown;
    ctaType?: unknown;
    ctaValue?: unknown;
    ctaButtonText?: unknown;
    bgStyle?: unknown;
    ctaColor?: unknown;
    logoUrl?: unknown;
    videoSource?: unknown;
    videoUrl?: unknown;
    youtubeUrl?: unknown;
    youtubeVideoId?: unknown;
    videoPosterUrl?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const nowIso = new Date().toISOString();

  if (body.action === 'update_creative') {
    if (existing.status !== 'rejected') {
      return NextResponse.json(
        { error: 'Creativul poate fi editat direct doar pentru campaniile respinse.' },
        { status: 400 }
      );
    }

    const title = String(body.title ?? existing.title).trim();
    const subtitle = String(body.subtitle ?? existing.subtitle ?? '').trim();
    const brandName = String(body.brandName ?? existing.brandName).trim();
    const ctaValue = String(body.ctaValue ?? existing.ctaValue).trim();

    if (!title || !brandName || !ctaValue) {
      return NextResponse.json(
        { error: 'Completează titlul, brandul și destinația CTA.' },
        { status: 400 }
      );
    }

    const bgStyle =
      body.bgStyle === 'accent' || body.bgStyle === 'dark' || body.bgStyle === 'light'
        ? body.bgStyle
        : existing.bgStyle || 'light';

    const rawCtaColor = typeof body.ctaColor === 'string' ? body.ctaColor.trim().toUpperCase() : '';
    const ctaColor = /^#[0-9A-F]{6}$/.test(rawCtaColor)
      ? rawCtaColor
      : existing.ctaColor || '#1668F3';

    const updated: Partial<AdCampaign> = {
      title,
      subtitle,
      brandName,
      desktopImageUrl:
        typeof body.desktopImageUrl === 'string'
          ? body.desktopImageUrl.trim()
          : existing.desktopImageUrl,
      mobileImageUrl:
        typeof body.mobileImageUrl === 'string'
          ? body.mobileImageUrl.trim()
          : existing.mobileImageUrl,
      logoUrl:
        typeof body.logoUrl === 'string'
          ? body.logoUrl.trim()
          : existing.logoUrl,
      ...(existing.displayMode === 'video'
        ? (() => {
            const nextSource: AdVideoSource =
              body.videoSource === 'youtube' || body.videoSource === 'upload'
                ? body.videoSource
                : existing.videoSource || 'upload';
            const nextYoutubeUrl =
              typeof body.youtubeUrl === 'string' ? body.youtubeUrl.trim() : existing.youtubeUrl || '';
            const nextYoutubeId =
              extractYoutubeVideoId(nextYoutubeUrl || String(body.youtubeVideoId || existing.youtubeVideoId || '')) || '';
            return {
              videoSource: nextSource,
              videoUrl:
                typeof body.videoUrl === 'string'
                  ? body.videoUrl.trim()
                  : existing.videoUrl || '',
              youtubeUrl: nextYoutubeUrl,
              youtubeVideoId: nextYoutubeId,
              videoPosterUrl:
                typeof body.videoPosterUrl === 'string'
                  ? body.videoPosterUrl.trim()
                  : existing.videoPosterUrl || '',
            };
          })()
        : {}),
      bgStyle,
      ctaColor,
      ctaType: (body.ctaType as AdCtaType) || existing.ctaType,
      ctaValue,
      ctaButtonText:
        typeof body.ctaButtonText === 'string'
          ? body.ctaButtonText.trim()
          : existing.ctaButtonText,
      status: 'pending_review',
      rejectionReason: '',
      updatedAt: nowIso,
    };

    await docRef.update(updated);
    return NextResponse.json({ ok: true, status: 'pending_review' });
  }

  if (body.action === 'duplicate' || body.action === 'extend') {
    const newId = `adc-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const cloned: AdCampaign = {
      ...existing,
      id: newId,
      status: 'pending_review',
      rejectionReason: undefined,
      stripeSessionId: undefined,
      proformaNumber:
        existing.paymentMethod === 'proforma'
          ? `PF-${new Date().getFullYear()}-${newId.slice(-5).toUpperCase()}`
          : undefined,
      stats: { impressions: 0, clicks: 0, spentEur: 0 },
      startsAt: null,
      endsAt: null,
      paidAt: null,
      reviewedAt: null,
      reviewedBy: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await adminDb.collection('ad_campaigns').doc(newId).set(cloned);
    return NextResponse.json({ ok: true, campaign: cloned });
  }

  return NextResponse.json({ error: 'Acțiune necunoscută.' }, { status: 400 });
}
