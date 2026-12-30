import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const header = req.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const auth = getAdminAuth();
  const db = getAdminDb();
  if (!token) return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  if (!auth || !db) return NextResponse.json({ error: 'Serviciu indisponibil.' }, { status: 503 });

  let uid: string;
  try {
    uid = (await auth.verifyIdToken(token)).uid;
  } catch {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as { listingId?: unknown };
    const id = typeof body.listingId === 'string' ? body.listingId : '';
    if (!id || id.length > 150 || id.includes('/')) {
      return NextResponse.json({ error: 'ID invalid.' }, { status: 400 });
    }
    const snap = await db.collection('listings').doc(id).get();
    if (!snap.exists) return NextResponse.json({ exists: false });
    const data = snap.data();
    if (!data || data.user_id !== uid) {
      return NextResponse.json({ error: 'Acces interzis.' }, { status: 403 });
    }
    return NextResponse.json({
      exists: true,
      listing: { id: snap.id, slug: data.slug, status: data.status },
    });
  } catch {
    return NextResponse.json({ error: 'Verificare indisponibilă.' }, { status: 503 });
  }
}
