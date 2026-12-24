import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-auth';
import type { AdPromoCode } from '@/lib/ads';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin.isAdmin) {
    return NextResponse.json({ error: admin.error || 'Acces interzis.' }, { status: admin.status });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ promos: [] });
  }

  const snap = await adminDb.collection('ad_promo_codes').limit(100).get();
  const promos = snap.docs
    .map((d) => ({ ...(d.data() as AdPromoCode), code: d.id }))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  return NextResponse.json({ promos });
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
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const code = String(body.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  if (!code || code.length < 3) {
    return NextResponse.json(
      { error: 'Codul trebuie să aibă cel puțin 3 caractere alfanumerice.' },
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

  await adminDb.collection('ad_promo_codes').doc(code).set(promo);
  return NextResponse.json({ ok: true, promo });
}

export async function PATCH(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin.isAdmin) {
    return NextResponse.json({ error: admin.error || 'Acces interzis.' }, { status: admin.status });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firestore Admin indisponibil.' }, { status: 500 });
  }

  let body: { code?: unknown; active?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const code = String(body.code || '').trim().toUpperCase();
  if (!code) {
    return NextResponse.json({ error: 'Cod lipsă.' }, { status: 400 });
  }

  await adminDb
    .collection('ad_promo_codes')
    .doc(code)
    .update({ active: Boolean(body.active) });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin.isAdmin) {
    return NextResponse.json({ error: admin.error || 'Acces interzis.' }, { status: admin.status });
  }

  const { searchParams } = new URL(req.url);
  const code = (searchParams.get('code') || '').trim().toUpperCase();
  if (!code) {
    return NextResponse.json({ error: 'Cod lipsă.' }, { status: 400 });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firestore Admin indisponibil.' }, { status: 500 });
  }

  await adminDb.collection('ad_promo_codes').doc(code).delete();
  return NextResponse.json({ ok: true });
}
