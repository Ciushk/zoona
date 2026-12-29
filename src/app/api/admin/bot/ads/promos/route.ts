import { NextResponse } from 'next/server';
import { writeAdminAuditLog } from '@/lib/admin-audit';
import { verifyAdminBotRequest } from '@/lib/admin-bot-auth';
import type { AdPromoCode } from '@/lib/ads';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

// Parity with /api/admin/ads/promos (GET, POST, PATCH, DELETE ?code=).

export async function GET(req: Request) {
  const authResult = verifyAdminBotRequest(req);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ promos: [] });
  }

  const snap = await adminDb.collection('ad_promo_codes').limit(100).get();
  const promos = snap.docs
    .map((d) => ({ ...(d.data() as AdPromoCode), code: d.id }))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  return NextResponse.json({ ok: true, count: promos.length, promos });
}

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
    code?: unknown;
    type?: unknown;
    value?: unknown;
    maxUses?: unknown;
    expiresAt?: unknown;
    description?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const code = String(body.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  if (!code || code.length < 3) {
    return NextResponse.json(
      { error: 'Code must have at least 3 alphanumeric characters.' },
      { status: 400 }
    );
  }

  const type =
    body.type === 'fixed' || body.type === 'bonus_days' ? body.type : 'percent';
  const value = Math.max(1, Number(body.value) || 0);
  const maxUses =
    typeof body.maxUses === 'number' && body.maxUses > 0 ? Math.round(body.maxUses) : null;

  const promo: AdPromoCode = {
    code,
    type,
    value,
    active: true,
    maxUses,
    usedCount: 0,
    expiresAt: typeof body.expiresAt === 'string' && body.expiresAt.trim() ? body.expiresAt.trim() : null,
    description: String(body.description || '').trim(),
    createdAt: new Date().toISOString(),
  };

  const ref = adminDb.collection('ad_promo_codes').doc(code);
  const prev = await ref.get();
  await ref.set(promo);

  const auditLogId = await writeAdminAuditLog(adminDb, {
    actor: 'admin-bot',
    action: prev.exists ? 'ad_promo.overwrite' : 'ad_promo.create',
    targetType: 'ad_promo',
    targetId: code,
    reason: 'Cod promo creat de admin bot.',
    previousState: prev.exists ? (prev.data() as Record<string, unknown>) : null,
    newState: promo as unknown as Record<string, unknown>,
  });

  return NextResponse.json({ ok: true, promo, auditLogId });
}

export async function PATCH(req: Request) {
  const authResult = verifyAdminBotRequest(req);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firestore Admin unavailable.' }, { status: 500 });
  }

  let body: { code?: unknown; active?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const code = String(body.code || '').trim().toUpperCase();
  if (!code) {
    return NextResponse.json({ error: 'Missing code.' }, { status: 400 });
  }

  const ref = adminDb.collection('ad_promo_codes').doc(code);
  const prev = await ref.get();
  if (!prev.exists) {
    return NextResponse.json({ error: 'Promo code not found.' }, { status: 404 });
  }

  const active = Boolean(body.active);
  await ref.update({ active });

  const auditLogId = await writeAdminAuditLog(adminDb, {
    actor: 'admin-bot',
    action: active ? 'ad_promo.activate' : 'ad_promo.deactivate',
    targetType: 'ad_promo',
    targetId: code,
    reason: active ? 'Cod promo activat.' : 'Cod promo dezactivat.',
    previousState: { active: Boolean((prev.data() as AdPromoCode).active) },
    newState: { active },
  });

  return NextResponse.json({ ok: true, auditLogId });
}

export async function DELETE(req: Request) {
  const authResult = verifyAdminBotRequest(req);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const { searchParams } = new URL(req.url);
  const code = (searchParams.get('code') || '').trim().toUpperCase();
  if (!code) {
    return NextResponse.json({ error: 'Missing code.' }, { status: 400 });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firestore Admin unavailable.' }, { status: 500 });
  }

  const ref = adminDb.collection('ad_promo_codes').doc(code);
  const prev = await ref.get();
  await ref.delete();

  const auditLogId = await writeAdminAuditLog(adminDb, {
    actor: 'admin-bot',
    action: 'ad_promo.delete',
    targetType: 'ad_promo',
    targetId: code,
    reason: 'Cod promo șters de admin bot.',
    previousState: prev.exists ? (prev.data() as Record<string, unknown>) : null,
    newState: null,
  });

  return NextResponse.json({ ok: true, auditLogId });
}
