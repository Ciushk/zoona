import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function bucharestDay(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Bucharest',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export async function GET(req: Request) {
  const auth = await verifyAdminRequest(req);
  if (!auth.isAdmin) {
    return NextResponse.json({ ok: false, error: auth.error || 'Acces interzis.' }, { status: auth.status });
  }
  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: 'Firebase Admin indisponibil.' }, { status: 503 });
  }

  const days: string[] = [];
  const now = Date.now();
  for (let i = 0; i < 14; i += 1) {
    days.push(bucharestDay(new Date(now - i * 86400000)));
  }
  const snaps = await db.getAll(...days.map((day) => db.collection('metrics_landing_daily').doc(day)));
  const rows = snaps.map((snap, index) => {
    const data = snap.exists ? snap.data() || {} : {};
    return {
      date: days[index],
      total: Number(data.total || 0),
      bySource: data.bySource || {},
      byCampaign: data.byCampaign || {},
      clickIds: data.clickIds || {},
      paths: data.paths || {},
    };
  });
  return NextResponse.json({ ok: true, days: rows }, { headers: { 'Cache-Control': 'no-store' } });
}
