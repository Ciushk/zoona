import { NextResponse } from 'next/server';
import { Resend } from 'resend';
import { getResendFromEmail, formatRomaniaDateTime } from '@/lib/email';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { LEGAL_CONFIG } from '@/lib/legal';

export const runtime = 'nodejs';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      target?: string;
      listingId?: string;
      reason?: string;
      details?: string;
      reporterName?: string;
      reporterEmail?: string;
      goodFaithConfirmed?: boolean;
      source?: 'dsa_form' | 'listing_modal';
    };

    const source = body.source === 'listing_modal' ? 'listing_modal' : 'dsa_form';
    const target = (body.target || body.listingId || '').trim().slice(0, 500);
    const listingId = (body.listingId || '').trim().slice(0, 120) || null;
    const reason = (body.reason || '').trim().slice(0, 200);
    const details = (body.details || '').trim().slice(0, 2000);
    const reporterName = (body.reporterName || '').trim().slice(0, 150);
    const reporterEmail = (body.reporterEmail || '').trim().slice(0, 200);
    const isChildAbuse = reason.toLowerCase().includes('abuz asupra minorilor');

    if (!target) {
      return NextResponse.json(
        { ok: false, error: 'Te rugăm să introduci linkul sau ID-ul anunțului raportat.' },
        { status: 400 }
      );
    }
    if (!reason) {
      return NextResponse.json(
        { ok: false, error: 'Te rugăm să selectezi motivul raportării.' },
        { status: 400 }
      );
    }

    if (source === 'dsa_form') {
      if (details.length < 20) {
        return NextResponse.json(
          { ok: false, error: 'Te rugăm să oferi o explicație detaliată (minim 20 de caractere).' },
          { status: 400 }
        );
      }
      if (!isChildAbuse && reporterName.length < 2) {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Te rugăm să introduci numele sau denumirea (obligatoriu conform art. 16 alin. 2 lit. c DSA).',
          },
          { status: 400 }
        );
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reporterEmail)) {
        return NextResponse.json(
          { ok: false, error: 'Te rugăm să introduci o adresă de email validă.' },
          { status: 400 }
        );
      }
      if (!body.goodFaithConfirmed) {
        return NextResponse.json(
          { ok: false, error: 'Confirmă declarația de bună-credință conform art. 16 alin. 2 lit. d DSA.' },
          { status: 400 }
        );
      }
    }

    let reporterUid: string | null = null;
    const authHeader = req.headers.get('authorization');
    const adminAuth = getAdminAuth();
    if (adminAuth && authHeader?.startsWith('Bearer ')) {
      try {
        const decoded = await adminAuth.verifyIdToken(authHeader.slice(7).trim());
        reporterUid = decoded.uid;
      } catch {
        // Optional auth
      }
    }

    const refId = `DSA-${Date.now().toString(36).toUpperCase()}`;
    const createdAt = new Date().toISOString();

    const adminDb = getAdminDb();
    if (adminDb) {
      await adminDb.collection('reports').doc(refId).set({
        id: refId,
        target,
        listing_id: listingId,
        reporter_id: reporterUid,
        reason,
        details: details || reason,
        reporterName: reporterName || (isChildAbuse ? 'Anonim (art. 16 DSA)' : ''),
        reporterEmail: reporterEmail || null,
        goodFaithConfirmed: Boolean(body.goodFaithConfirmed ?? true),
        status: 'open',
        source,
        createdAt,
        created_at: createdAt,
      });
      const { emitAdminBotWebhook } = await import('@/lib/admin-bot-webhook');
      emitAdminBotWebhook({
        event: 'report.created',
        id: refId,
        ...(listingId ? { listingId } : {}),
        ...(reporterUid ? { userId: reporterUid } : {}),
        timestamp: createdAt,
      });
    }

    const apiKey = process.env.RESEND_API_KEY?.trim();
    let emailSent = false;

    if (apiKey) {
      const resend = new Resend(apiKey);
      const from = getResendFromEmail();
      const timestamp = formatRomaniaDateTime();

      const tasks: Promise<unknown>[] = [];

      // 1. Internal alert to contact@pixel-webapp.ro
      tasks.push(
        resend.emails.send({
          from,
          to: LEGAL_CONFIG.contactEmail,
          replyTo: reporterEmail || LEGAL_CONFIG.dsaEmail,
          subject: `[Raportare DSA ${refId}] ${reason}`,
          html: `
            <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#0f172a">
              <h2 style="margin:0 0 12px;font-size:18px;color:#0f172a">Notificare nouă DSA — ${escapeHtml(refId)}</h2>
              <p style="margin:0 0 8px;font-size:14px"><strong>Data:</strong> ${escapeHtml(timestamp)}</p>
              <p style="margin:0 0 8px;font-size:14px"><strong>Sursă:</strong> ${escapeHtml(source)}</p>
              <p style="margin:0 0 8px;font-size:14px"><strong>Anunț / Target:</strong> ${escapeHtml(target)}</p>
              <p style="margin:0 0 8px;font-size:14px"><strong>Motiv:</strong> ${escapeHtml(reason)}</p>
              <p style="margin:0 0 8px;font-size:14px"><strong>Nume / Denumire:</strong> ${escapeHtml(reporterName || 'Nespecificat')}</p>
              <p style="margin:0 0 16px;font-size:14px"><strong>Email expeditor:</strong> ${escapeHtml(reporterEmail || 'Nespecificat')}</p>
              <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px;font-size:14px;white-space:pre-wrap">${escapeHtml(details || 'Fără detalii suplimentare.')}</div>
            </div>
          `,
        })
      );

      // 2. Confirmation email to reporter (if email provided)
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reporterEmail)) {
        tasks.push(
          resend.emails.send({
            from,
            to: reporterEmail,
            replyTo: LEGAL_CONFIG.dsaEmail,
            subject: `Confirmare înregistrare sesizare Zoona (${refId})`,
            html: `
              <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#0f172a">
                <h2 style="margin:0 0 12px;font-size:18px;color:#1668f3">Sesizarea ta a fost înregistrată</h2>
                <p style="margin:0 0 12px;font-size:14px;line-height:1.5">
                  Confirmăm primirea notificării tale conform Regulamentului (UE) 2022/2065 (DSA) pe platforma Zoona (${LEGAL_CONFIG.companyName}).
                </p>
                <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin:0 0 16px">
                  <p style="margin:0 0 6px;font-size:14px"><strong>Număr de referință:</strong> <span style="font-family:monospace">${escapeHtml(refId)}</span></p>
                  <p style="margin:0 0 6px;font-size:14px"><strong>Motiv:</strong> ${escapeHtml(reason)}</p>
                  <p style="margin:0;font-size:14px"><strong>Data înregistrării:</strong> ${escapeHtml(timestamp)}</p>
                </div>
                <p style="margin:0;font-size:13px;color:#475569;line-height:1.5">
                  Echipa noastră va analiza sesizarea cu diligență și îți va comunica decizia pe această adresă de email. Pentru detalii suplimentare ne poți scrie la ${escapeHtml(LEGAL_CONFIG.dsaEmail)} menționând numărul ${escapeHtml(refId)}.
                </p>
              </div>
            `,
          })
        );
      }

      try {
        await Promise.allSettled(tasks);
        emailSent = true;
      } catch {
        emailSent = false;
      }
    }

    return NextResponse.json({
      ok: true,
      id: refId,
      emailSent,
    });
  } catch (err) {
    console.error('[api/reports/dsa] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Nu am putut înregistra raportarea. Încearcă din nou.' },
      { status: 500 }
    );
  }
}
