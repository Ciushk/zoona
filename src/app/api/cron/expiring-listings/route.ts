import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getListingExpiresAtMs, isListingPromoted } from '@/lib/listing-lifecycle';
import { notifyUser } from '@/lib/notifications';
import { getPromotionPackage } from '@/lib/pricing';
import type { Listing } from '@/lib/types';

const DAY_MS = 24 * 60 * 60 * 1000;
const THREE_DAYS_MS = 3 * DAY_MS;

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
  const nowIso = new Date(nowMs).toISOString();

  const [activeSnap, expiredSnap] = await Promise.all([
    adminDb.collection('listings').where('status', '==', 'active').get(),
    adminDb.collection('listings').where('status', '==', 'expired').get(),
  ]);

  let expiringNotifiedCount = 0;
  let expiredNotifiedCount = 0;
  let autoBumpedCount = 0;

  for (const docSnap of activeSnap.docs) {
    const data = docSnap.data() as Listing;
    const expiresAtMs = getListingExpiresAtMs(data);
    const remainingMs = expiresAtMs - nowMs;

    // 1. Anunț expirat -> trecere la status 'expired' + notificare Push & Email
    if (remainingMs <= 0) {
      const updates: Record<string, unknown> = {
        status: 'expired',
        updated_at: nowIso,
      };

      if (!data.expiredNotificationSentAt) {
        await notifyUser(data.user_id, {
          category: 'my_listings',
          title: 'Anunțul tău a expirat',
          body: `„${data.title}” a expirat și nu mai este vizibil. Îl poți reactiva gratuit cu un click din Contul meu.`,
          url: '/cont',
          tag: `expired-${data.id}`,
          emailSubject: `Anunțul tău „${data.title}” a expirat — reactivează-l gratuit`,
          ctaLabel: 'Reactivează anunțul',
        });
        updates.expiredNotificationSentAt = nowIso;
        expiredNotifiedCount += 1;
      }

      await docSnap.ref.update(updates).catch(() => {});
      continue;
    }

    // 2. Cu 3 zile înainte de expirare -> notificare Push & Email
    if (!data.expiryReminderSentAt && remainingMs <= THREE_DAYS_MS) {
      const daysLeft = Math.max(1, Math.ceil(remainingMs / DAY_MS));
      await notifyUser(data.user_id, {
        category: 'my_listings',
        title: `Anunțul tău expiră în ${daysLeft} ${daysLeft === 1 ? 'zi' : 'zile'}`,
        body: `„${data.title}” expiră în curând. Îl poți republica gratuit din Contul meu.`,
        url: '/cont',
        tag: `expiring-${data.id}`,
        emailSubject: `Anunțul tău „${data.title}” expiră în ${daysLeft} ${daysLeft === 1 ? 'zi' : 'zile'}`,
        ctaLabel: 'Gestionează anunțul',
      });

      await docSnap.ref
        .update({ expiryReminderSentAt: nowIso })
        .catch(() => {});
      expiringNotifiedCount += 1;
    }

    // 3. Reactualizări automate (auto-bumps) pentru pachetele Standard (7 zile) și Pro (30 zile)
    const remainingBumps = Number(data.auto_bumps_remaining ?? 0);
    if (
      remainingBumps > 0 &&
      data.next_bump_at &&
      isListingPromoted(data, nowMs)
    ) {
      const nextBumpMs = new Date(data.next_bump_at).getTime();
      if (!Number.isNaN(nextBumpMs) && nextBumpMs <= nowMs) {
        const pkg = getPromotionPackage(data.promotion_tier, data.category_id);
        const nextRemaining = remainingBumps - 1;
        const intervalMs = (pkg?.bumpIntervalDays || 0) * DAY_MS;
        const promotedUntilMs = data.promoted_until
          ? new Date(data.promoted_until).getTime()
          : 0;
        const candidateNextMs = nowMs + intervalMs;
        const nextBumpAt =
          nextRemaining > 0 &&
          intervalMs > 0 &&
          (promotedUntilMs === 0 || candidateNextMs < promotedUntilMs)
            ? new Date(candidateNextMs).toISOString()
            : null;

        await docSnap.ref
          .update({
            bumped_at: nowIso,
            updated_at: nowIso,
            auto_bumps_remaining: nextRemaining,
            next_bump_at: nextBumpAt,
          })
          .catch(() => {});
        autoBumpedCount += 1;
      }
    }
  }

  // Fallback: anunțuri deja marcate 'expired' care nu au primit încă notificarea de expirare
  for (const docSnap of expiredSnap.docs) {
    const data = docSnap.data() as Listing;
    if (data.expiredNotificationSentAt) continue;

    await notifyUser(data.user_id, {
      category: 'my_listings',
      title: 'Anunțul tău a expirat',
      body: `„${data.title}” a expirat și nu mai este vizibil. Îl poți reactiva gratuit cu un click din Contul meu.`,
      url: '/cont',
      tag: `expired-${data.id}`,
      emailSubject: `Anunțul tău „${data.title}” a expirat — reactivează-l gratuit`,
      ctaLabel: 'Reactivează anunțul',
    });

    await docSnap.ref
      .update({ expiredNotificationSentAt: nowIso })
      .catch(() => {});
    expiredNotifiedCount += 1;
  }

  return NextResponse.json({
    ok: true,
    notifiedCount: expiringNotifiedCount,
    expiringNotifiedCount,
    expiredNotifiedCount,
    autoBumpedCount,
  });
}
