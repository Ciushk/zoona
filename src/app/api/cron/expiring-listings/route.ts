import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getListingExpiresAtMs } from '@/lib/listing-lifecycle';
import { notifyUser } from '@/lib/notifications';
import type { Listing } from '@/lib/types';

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

export async function POST(req: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!cronSecret || provided !== cronSecret) {
    return NextResponse.json({ error: 'Acces neautorizat.' }, { status: 401 });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firebase Admin indisponibil.' }, { status: 500 });
  }

  const nowMs = Date.now();
  const snap = await adminDb
    .collection('listings')
    .where('status', '==', 'active')
    .get();

  let notifiedCount = 0;

  for (const docSnap of snap.docs) {
    const data = docSnap.data() as Listing & { expiryReminderSentAt?: string };
    if (data.expiryReminderSentAt) continue;

    const expiresAtMs = getListingExpiresAtMs(data);
    const remainingMs = expiresAtMs - nowMs;

    if (remainingMs > 0 && remainingMs <= THREE_DAYS_MS) {
      const daysLeft = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
      await notifyUser(data.user_id, {
        category: 'my_listings',
        title: `Anunțul tău expiră în ${daysLeft} ${daysLeft === 1 ? 'zi' : 'zile'}`,
        body: `„${data.title}” expiră în curând. Îl poți republica gratuit din Contul meu.`,
        url: '/cont',
        tag: `expiring-${data.id}`,
        emailSubject: `Anunțul tău „${data.title}” expiră în ${daysLeft} zile`,
        ctaLabel: 'Gestionează anunțul',
      });

      await docSnap.ref
        .update({ expiryReminderSentAt: new Date(nowMs).toISOString() })
        .catch(() => {});
      notifiedCount += 1;
    }
  }

  return NextResponse.json({ ok: true, notifiedCount });
}
