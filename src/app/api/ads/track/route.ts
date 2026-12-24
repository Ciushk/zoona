import crypto from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { AD_SLOTS_META, type AdCampaign } from '@/lib/ads';
import { getAdminDb } from '@/lib/firebase-admin';

const BOT_UA_REGEX =
  /bot|crawler|spider|headless|lighthouse|pingdom|uptimerobot|curl|wget|python-requests|go-http-client|slurp|bingpreview|facebookexternalhit/i;

// Short-window in-memory deduplication (per instance) to prevent rapid spam
const recentEvents = new Map<string, number>();
const DEDUP_WINDOW_MS = 60_000;

function cleanupRecentEvents(now: number) {
  if (recentEvents.size < 2000) return;
  for (const [k, exp] of recentEvents.entries()) {
    if (exp <= now) recentEvents.delete(k);
  }
}

function getRomaniaDateKey(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Bucharest',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export async function POST(req: Request) {
  const ua = req.headers.get('user-agent') || '';
  if (!ua || BOT_UA_REGEX.test(ua)) {
    return NextResponse.json({ ok: true, skipped: 'bot' });
  }

  let body: { campaignId?: unknown; adId?: unknown; event?: unknown };
  try {
    body = (await req.json()) as { campaignId?: unknown; adId?: unknown; event?: unknown };
  } catch {
    return NextResponse.json({ ok: false, error: 'Payload invalid.' }, { status: 400 });
  }

  const campaignId = String(body.campaignId || body.adId || '').trim();
  const event = body.event === 'click' ? 'click' : body.event === 'impression' ? 'impression' : null;

  if (!campaignId || !event) {
    return NextResponse.json({ ok: false, error: 'Parametri invalizi.' }, { status: 400 });
  }

  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown';
  const fingerprint = crypto
    .createHash('sha256')
    .update(`${ip}:${ua}`)
    .digest('hex')
    .slice(0, 16);
  const dedupKey = `${fingerprint}:${campaignId}:${event}`;
  const now = Date.now();
  cleanupRecentEvents(now);

  const prevExp = recentEvents.get(dedupKey);
  if (prevExp && prevExp > now) {
    return NextResponse.json({ ok: true, skipped: 'dedup' });
  }
  recentEvents.set(dedupKey, now + DEDUP_WINDOW_MS);

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ ok: true, skipped: 'no-db' });
  }

  try {
    const campaignRef = adminDb.collection('ad_campaigns').doc(campaignId);
    const snap = await campaignRef.get();
    if (!snap.exists) {
      return NextResponse.json({ ok: true, skipped: 'not-found' });
    }

    const campaign = snap.data() as AdCampaign;
    if (campaign.status !== 'active' && campaign.status !== 'scheduled') {
      return NextResponse.json({ ok: true, skipped: 'inactive' });
    }

    const dateKey = getRomaniaDateKey();
    const dailyRef = adminDb.collection('ad_daily_stats').doc(`${campaignId}_${dateKey}`);
    const slotMeta = AD_SLOTS_META[campaign.slot] || AD_SLOTS_META.in_feed;

    let spentIncrement = 0;
    if (campaign.billingModel === 'cpm' && event === 'impression' && slotMeta.cpmEur) {
      spentIncrement = slotMeta.cpmEur / 1000;
    } else if (campaign.billingModel === 'cpc' && event === 'click' && slotMeta.cpcEur) {
      spentIncrement = slotMeta.cpcEur;
    }

    const campaignUpdate: Record<string, unknown> = {
      [event === 'click' ? 'stats.clicks' : 'stats.impressions']: FieldValue.increment(1),
      updatedAt: new Date().toISOString(),
    };
    if (spentIncrement > 0) {
      campaignUpdate['stats.spentEur'] = FieldValue.increment(spentIncrement);
    }

    await Promise.all([
      campaignRef.update(campaignUpdate),
      dailyRef.set(
        {
          id: `${campaignId}_${dateKey}`,
          campaignId,
          date: dateKey,
          impressions: FieldValue.increment(event === 'impression' ? 1 : 0),
          clicks: FieldValue.increment(event === 'click' ? 1 : 0),
        },
        { merge: true }
      ),
    ]);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[ads/track] error:', err);
    return NextResponse.json({ ok: true, skipped: 'error' });
  }
}
