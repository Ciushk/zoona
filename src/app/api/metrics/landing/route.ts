import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 30;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for') || '';
  const first = forwarded.split(',')[0]?.trim();
  return first || req.headers.get('x-real-ip') || 'unknown';
}

function isRateLimited(key: string): boolean {
  const now = Date.now();
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
  }
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  return bucket.count > RATE_LIMIT_MAX;
}

function clip(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase().slice(0, 64);
}

function sanitizeKey(value: string): string {
  const cleaned = value
    .normalize('NFKD')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned || 'unknown';
}

function sanitizePath(value: unknown): string {
  if (typeof value !== 'string') return '/';
  const path = value.split('?')[0].split('#')[0].trim();
  if (!path.startsWith('/') || path.length > 120) return '/';
  if (!/^\/[a-zA-Z0-9/_\-.]*$/.test(path)) return '/';
  return path;
}

function bucharestDay(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Bucharest',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export async function POST(req: Request) {
  if (isRateLimited(clientIp(req))) {
    return NextResponse.json({ ok: false }, { status: 429, headers: { 'Cache-Control': 'no-store' } });
  }

  const raw = await req.text();
  if (!raw || raw.length > 2000) {
    return NextResponse.json({ ok: false }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const utmSource = clip(body.utm_source);
  const utmMedium = clip(body.utm_medium);
  const utmCampaign = clip(body.utm_campaign);
  const hasTtclid = body.hasTtclid === true;
  const hasGclid = body.hasGclid === true;
  const hasFbclid = body.hasFbclid === true;
  if (!utmSource && !utmMedium && !utmCampaign && !hasTtclid && !hasGclid && !hasFbclid) {
    return NextResponse.json({ ok: false }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const path = sanitizePath(body.path);
  let source = utmSource;
  if (!source) {
    if (hasTtclid) source = 'tiktok';
    else if (hasGclid) source = 'google';
    else if (hasFbclid) source = 'facebook';
    else source = 'unknown';
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }

  const day = bucharestDay();
  const inc = FieldValue.increment(1);
  const update: Record<string, unknown> = {
    date: day,
    updatedAt: FieldValue.serverTimestamp(),
    total: inc,
    bySource: { [sanitizeKey(source)]: inc },
    paths: { [sanitizeKey(path)]: inc },
  };
  if (utmCampaign) update.byCampaign = { [sanitizeKey(utmCampaign)]: inc };
  if (utmMedium) update.byMedium = { [sanitizeKey(utmMedium)]: inc };

  const clickIds: Record<string, unknown> = {};
  if (hasTtclid) clickIds.ttclid = inc;
  if (hasGclid) clickIds.gclid = inc;
  if (hasFbclid) clickIds.fbclid = inc;
  if (Object.keys(clickIds).length) update.clickIds = clickIds;

  const inApp: Record<string, unknown> = {};
  if (body.isTikTokInApp === true) inApp.tiktok = inc;
  if (body.isFbInApp === true) inApp.facebook = inc;
  if (Object.keys(inApp).length) update.inApp = inApp;

  await db.collection('metrics_landing_daily').doc(day).set(update, { merge: true });
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}
