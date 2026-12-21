import { createHmac, timingSafeEqual } from 'crypto';
import { Resend } from 'resend';
import { LEGAL_CONFIG } from './legal';
import type { NotificationCategory } from './types';

function getUnsubscribeSecret(): string {
  return (
    process.env.VAPID_PRIVATE_KEY ||
    process.env.CRON_SECRET ||
    process.env.STRIPE_SECRET_KEY ||
    'zoona-email-unsubscribe-secret'
  );
}

export function createUnsubscribeToken(uid: string, category?: NotificationCategory): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid,
      category: category || 'all',
      iat: Date.now(),
    }),
    'utf8'
  ).toString('base64url');
  const sig = createHmac('sha256', getUnsubscribeSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyUnsubscribeToken(
  token: string
): { uid: string; category: NotificationCategory | 'all' } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expected = createHmac('sha256', getUnsubscribeSecret())
    .update(payload)
    .digest('base64url');

  try {
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      category?: NotificationCategory | 'all';
    };
    if (!decoded.uid) return null;
    return {
      uid: decoded.uid,
      category: decoded.category || 'all',
    };
  } catch {
    return null;
  }
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildZoonaEmailHtml(params: {
  heading: string;
  body: string;
  ctaLabel: string;
  ctaUrl: string;
  unsubscribeUrl: string;
  settingsUrl: string;
}): string {
  const heading = escapeHtml(params.heading);
  const body = escapeHtml(params.body);
  const ctaLabel = escapeHtml(params.ctaLabel);

  return `<!DOCTYPE html>
<html lang="ro">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${heading}</title>
</head>
<body style="margin:0;padding:0;background-color:#F7F8FA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F7F8FA;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background-color:#2563EB;padding:18px 24px;">
              <span style="font-size:20px;font-weight:800;letter-spacing:-0.02em;color:#FFFFFF;">Zoona<span style="color:#F97316;">.ro</span></span>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 24px 20px 24px;">
              <h1 style="margin:0 0 12px 0;font-size:20px;line-height:1.3;font-weight:800;color:#0F172A;">${heading}</h1>
              <p style="margin:0 0 22px 0;font-size:15px;line-height:1.6;color:#475569;">${body}</p>
              <a href="${params.ctaUrl}" style="display:inline-block;background-color:#F97316;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:700;padding:12px 22px;border-radius:12px;">${ctaLabel}</a>
            </td>
          </tr>
          <tr>
            <td style="border-top:1px solid #E2E8F0;background-color:#F8FAFC;padding:16px 24px;font-size:12px;line-height:1.5;color:#64748B;">
              <p style="margin:0 0 6px 0;"><strong>${LEGAL_CONFIG.companyName}</strong> · CUI ${LEGAL_CONFIG.cui} · ${LEGAL_CONFIG.address}</p>
              <p style="margin:0;">
                <a href="${params.settingsUrl}" style="color:#2563EB;text-decoration:underline;">Gestionează notificările</a>
                &nbsp;·&nbsp;
                <a href="${params.unsubscribeUrl}" style="color:#64748B;text-decoration:underline;">Dezabonare rapidă</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendZoonaEmail(params: {
  to: string;
  subject: string;
  heading: string;
  body: string;
  ctaLabel: string;
  ctaPath: string;
  uid: string;
  category?: NotificationCategory;
}): Promise<{ sent: boolean; skipped?: boolean; reason?: string; id?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    console.info('[Zoona Email] RESEND_API_KEY not configured — email skipped:', params.subject);
    return { sent: false, skipped: true, reason: 'RESEND_API_KEY not configured' };
  }

  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://zoona.ro').replace(/\/+$/, '');
  const ctaUrl = params.ctaPath.startsWith('http')
    ? params.ctaPath
    : `${baseUrl}${params.ctaPath.startsWith('/') ? '' : '/'}${params.ctaPath}`;
  const token = createUnsubscribeToken(params.uid, params.category);
  const unsubscribeUrl = `${baseUrl}/api/notifications/unsubscribe-email?token=${encodeURIComponent(token)}`;
  const settingsUrl = `${baseUrl}/cont`;

  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim() || 'Zoona <notificari@zoona.ro>';
  const html = buildZoonaEmailHtml({
    heading: params.heading,
    body: params.body,
    ctaLabel: params.ctaLabel,
    ctaUrl,
    unsubscribeUrl,
    settingsUrl,
  });

  try {
    const resend = new Resend(apiKey);
    const result = await resend.emails.send({
      from: fromEmail,
      to: params.to,
      subject: params.subject,
      html,
    });

    if (result.error) {
      console.warn('[Zoona Email] Resend API error:', result.error);
      return { sent: false, reason: result.error.message };
    }

    return { sent: true, id: result.data?.id };
  } catch (err) {
    console.warn('[Zoona Email] Unexpected error:', err);
    return {
      sent: false,
      reason: err instanceof Error ? err.message : 'Eroare la trimiterea emailului.',
    };
  }
}
