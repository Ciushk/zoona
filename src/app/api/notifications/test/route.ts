import { NextResponse } from 'next/server';
import { sendNotification, setVapidDetails } from 'web-push';
import { isResendConfigured, sendZoonaEmail } from '@/lib/email';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { isVapidConfigured } from '@/lib/notifications';
import type { PushSubscriptionRecord, UserProfile } from '@/lib/types';

export async function POST(req: Request) {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json({ error: 'Firebase Admin indisponibil.' }, { status: 500 });
  }

  let uid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ error: 'Sesiune invalidă.' }, { status: 401 });
  }

  let body: { channel?: 'push' | 'email' | 'both' };
  try {
    body = (await req.json()) as { channel?: 'push' | 'email' | 'both' };
  } catch {
    body = { channel: 'both' };
  }

  const channel = body.channel || 'both';
  const userRef = adminDb.collection('users').doc(uid);
  const userSnap = await userRef.get();
  const user = userSnap.exists ? (userSnap.data() as UserProfile) : null;

  let pushSent = 0;
  let pushMessage = '';
  let emailSent = false;
  let emailMessage = '';

  if (channel === 'push' || channel === 'both') {
    if (!isVapidConfigured()) {
      pushMessage =
        'Cheile VAPID pentru Web Push nu sunt încă configurate pe server (NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY).';
    } else {
      setVapidDetails(
        process.env.VAPID_SUBJECT?.trim() || 'mailto:contact@pixel-webapp.ro',
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!.trim(),
        process.env.VAPID_PRIVATE_KEY!.trim()
      );
      const subsSnap = await userRef.collection('pushSubscriptions').get();
      if (subsSnap.empty) {
        pushMessage = 'Nu ai niciun dispozitiv abonat la notificări Push momentan.';
      } else {
        const payload = JSON.stringify({
          title: 'Notificare de test Zoona',
          body: 'Notificările Push funcționează corect pe acest dispozitiv!',
          url: '/cont',
          tag: 'zoona-test-push',
          icon: '/icons/icon-192.png',
        });
        await Promise.all(
          subsSnap.docs.map(async (d) => {
            const sub = d.data() as PushSubscriptionRecord;
            try {
              await sendNotification(
                { endpoint: sub.endpoint, keys: sub.keys },
                payload
              );
              pushSent += 1;
            } catch (err: unknown) {
              const code =
                typeof err === 'object' && err !== null && 'statusCode' in err
                  ? Number((err as { statusCode: unknown }).statusCode)
                  : 0;
              if (code === 404 || code === 410) {
                await d.ref.delete().catch(() => {});
              }
            }
          })
        );
        pushMessage =
          pushSent > 0
            ? `Notificare Push trimisă către ${pushSent} ${pushSent === 1 ? 'dispozitiv' : 'dispozitive'}.`
            : 'Nu s-a putut livra notificarea Push (subscripție expirată sau blocată).';
      }
    }
  }

  if (channel === 'email' || channel === 'both') {
    const targetEmail = (user?.notificationEmail || user?.email || '').trim();
    if (!targetEmail) {
      emailMessage = 'Completează mai întâi o adresă de email pentru notificări.';
    } else if (!isResendConfigured()) {
      emailMessage =
        'Serviciul de email Resend nu este încă activat pe server (RESEND_API_KEY lipsește). Template-ul este pregătit.';
    } else {
      const res = await sendZoonaEmail({
        to: targetEmail,
        subject: 'Notificare de test — Zoona.ro',
        heading: 'Test notificări prin email Zoona',
        body: `Salut! Aceasta este o notificare de test trimisă către ${targetEmail}. Vei primi aici alertele activate în contul tău Zoona.`,
        ctaLabel: 'Deschide setările de notificări',
        ctaPath: '/cont',
        uid,
      });
      emailSent = res.sent;
      emailMessage = res.sent
        ? `Email de test trimis către ${targetEmail}.`
        : res.reason || 'Nu am putut trimite emailul de test.';
    }
  }

  return NextResponse.json({
    ok: true,
    pushSent,
    pushMessage,
    emailSent,
    emailMessage,
  });
}
