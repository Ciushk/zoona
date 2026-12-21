import { NextResponse } from 'next/server';
import { verifyUnsubscribeToken } from '@/lib/email';
import { getAdminDb } from '@/lib/firebase-admin';

async function applyUnsubscribe(token: string): Promise<boolean> {
  const parsed = verifyUnsubscribeToken(token);
  if (!parsed) return false;

  const adminDb = getAdminDb();
  if (adminDb) {
    const userRef = adminDb.collection('users').doc(parsed.uid);
    if (parsed.category === 'all') {
      await userRef.set({ emailNotificationsEnabled: false }, { merge: true }).catch(() => {});
    } else {
      await userRef
        .set(
          {
            notificationPreferences: {
              [parsed.category]: { email: false },
            },
          },
          { merge: true }
        )
        .catch(() => {});
    }
  }
  return true;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const token = (searchParams.get('token') || '').trim();
  const ok = await applyUnsubscribe(token);

  if (!ok) {
    return new NextResponse(
      `<!DOCTYPE html><html lang="ro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Link invalid | Zoona</title></head><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#F7F8FA;padding:40px 16px;text-align:center;color:#0F172A;"><div style="max-width:460px;margin:0 auto;background:#fff;padding:28px;border-radius:16px;border:1px solid #E2E8F0;"><h1 style="font-size:20px;margin:0 0 10px;">Link de dezabonare invalid</h1><p style="font-size:14px;color:#475569;line-height:1.5;">Poți gestiona oricând preferințele de notificări direct din contul tău Zoona.</p><a href="/cont?tab=notificari" style="display:inline-block;margin-top:16px;background:#2563EB;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:700;font-size:14px;">Gestionează notificările în cont</a></div></body></html>`,
      { status: 400, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }

  return new NextResponse(
    `<!DOCTYPE html><html lang="ro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Dezabonare confirmată | Zoona</title></head><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#F7F8FA;padding:40px 16px;text-align:center;color:#0F172A;"><div style="max-width:460px;margin:0 auto;background:#fff;padding:28px;border-radius:16px;border:1px solid #E2E8F0;"><h1 style="font-size:20px;margin:0 0 10px;">Ai fost dezabonat cu succes</h1><p style="font-size:14px;color:#475569;line-height:1.5;">Nu vei mai primi aceste notificări prin email de la Zoona. Poți reactiva preferințele oricând din Contul meu.</p><a href="/cont?tab=notificari" style="display:inline-block;margin-top:16px;background:#2563EB;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:700;font-size:14px;">Gestionează notificările în cont</a></div></body></html>`,
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

export async function POST(req: Request) {
  const { searchParams } = new URL(req.url);
  const token = (searchParams.get('token') || '').trim();
  const ok = await applyUnsubscribe(token);
  if (!ok) {
    return NextResponse.json({ ok: false, error: 'Token invalid.' }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
