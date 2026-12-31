import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase-admin';

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || id.length > 160) {
    return NextResponse.json({ error: 'ID invalid.' }, { status: 400 });
  }
  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  try {
    const ref = db.collection('jobs').doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: 'Job inexistent.' }, { status: 404 });
    }
    await ref.update({
      externalClicksCount: FieldValue.increment(1),
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[POST /api/jobs/[id]/external-click] error:', err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
