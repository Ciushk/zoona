import { createHmac, timingSafeEqual } from 'crypto';
import { Resend } from 'resend';
import { LEGAL_CONFIG } from './legal';
import type { NotificationCategory, PriceType } from './types';

export interface SavedSearchEmailListing {
  title: string;
  price: number;
  currency: string;
  priceType?: PriceType;
  city: string;
  county: string;
  slug: string;
  thumbnailUrl?: string | null;
}

export interface EmailSendResult {
  sent: boolean;
  skipped?: boolean;
  reason?: string;
  id?: string;
}

export function getAppUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    'https://zoona.ro'
  ).replace(/\/+$/, '');
}

export function getResendFromEmail(): string {
  return process.env.RESEND_FROM_EMAIL?.trim() || 'Zoona <noreply@zoona.ro>';
}

export function formatRomaniaDateTime(date: Date = new Date()): string {
  try {
    const formatted = new Intl.DateTimeFormat('ro-RO', {
      timeZone: 'Europe/Bucharest',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
    return `${formatted} (ora României)`;
  } catch {
    return `${date.toISOString().replace('T', ' ').slice(0, 16)} UTC`;
  }
}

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
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveAbsoluteUrl(rawUrl: string, appUrl: string): string {
  if (!rawUrl) return appUrl;
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
  return `${appUrl}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
}

function formatListingPrice(listing: SavedSearchEmailListing): string {
  if (listing.priceType === 'free') return 'Gratuit';
  if (listing.priceType === 'exchange') return 'Schimb';
  if (listing.priceType === 'on_request') return 'Preț la cerere';
  if (!listing.price || listing.price <= 0) return 'Gratuit';

  const formattedNum = new Intl.NumberFormat('ro-RO', {
    maximumFractionDigits: 0,
  }).format(listing.price);
  const curr = listing.currency === 'EUR' ? '€' : 'lei';
  return `${formattedNum} ${curr}`;
}

function formatListingLocation(city: string, county: string): string {
  const cleanCity = (city || '').trim();
  const cleanCounty = (county || '').trim();
  if (!cleanCity && !cleanCounty) return 'România';
  if (!cleanCounty || cleanCity.toLowerCase() === cleanCounty.toLowerCase()) {
    return cleanCity || cleanCounty;
  }
  return `${cleanCity}, jud. ${cleanCounty}`;
}

export interface ZoonaEmailLayoutParams {
  title: string;
  preheader?: string;
  contentHtml: string;
  mode: 'notification' | 'transactional';
  unsubscribeUrl?: string;
  settingsUrl?: string;
  appUrl?: string;
}

/**
 * Layout HTML responsive comun (max-width 600px, inline CSS compatibil Gmail / Apple Mail / Outlook / Yahoo)
 * cu header Zoona și footer legal obligatoriu RO/UE (GDPR).
 */
export function wrapZoonaEmailLayout(params: ZoonaEmailLayoutParams): string {
  const appUrl = (params.appUrl || getAppUrl()).replace(/\/+$/, '');
  const title = escapeHtml(params.title);
  const preheader = escapeHtml(params.preheader || params.title);
  const termsUrl = `${appUrl}/termeni`;
  const privacyUrl = `${appUrl}/confidentialitate`;
  const cookiesUrl = `${appUrl}/cookies`;
  const settingsUrl = params.settingsUrl || `${appUrl}/cont?tab=notificari`;
  const unsubscribeUrl = params.unsubscribeUrl || '';

  const modeNoticeHtml =
    params.mode === 'notification'
      ? `<tr>
            <td style="padding:16px 24px 12px 24px;border-top:1px solid #E2E8F0;background-color:#F8FAFC;font-size:12px;line-height:1.6;color:#475569;">
              <p style="margin:0 0 8px 0;">
                Primești acest email deoarece ai notificările activate în contul tău Zoona.
              </p>
              <p style="margin:0;">
                ${
                  unsubscribeUrl
                    ? `<a href="${escapeHtml(unsubscribeUrl)}" style="color:#DC2626;font-weight:700;text-decoration:underline;">Dezabonare cu 1 click</a>&nbsp;&nbsp;·&nbsp;&nbsp;`
                    : ''
                }<a href="${escapeHtml(settingsUrl)}" style="color:#2563EB;font-weight:600;text-decoration:underline;">Gestionează notificările în cont</a>
              </p>
            </td>
          </tr>`
      : `<tr>
            <td style="padding:14px 24px 12px 24px;border-top:1px solid #E2E8F0;background-color:#F8FAFC;font-size:12px;line-height:1.6;color:#475569;">
              <p style="margin:0;">
                Acesta este un email automat, strict tranzacțional, legat de securitatea contului tău Zoona. Nu necesită răspuns.
              </p>
            </td>
          </tr>`;

  return `<!DOCTYPE html>
<html lang="ro" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="x-apple-disable-message-reformatting" />
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background-color:#F7F8FA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#F7F8FA;">${preheader}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F7F8FA;width:100%;">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;width:100%;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;">
          <!-- Header Zoona -->
          <tr>
            <td style="background-color:#2563EB;padding:20px 24px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="left" valign="middle">
                    <a href="${escapeHtml(appUrl)}" style="text-decoration:none;display:inline-block;">
                      <span style="font-size:24px;line-height:28px;font-weight:800;letter-spacing:-0.03em;color:#FFFFFF;">Zoona<span style="color:#F97316;">.ro</span></span>
                    </a>
                  </td>
                  <td align="right" valign="middle" style="font-size:12px;line-height:16px;font-weight:600;color:#DBEAFE;">
                    Anunțuri locale din România
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Conținut principal -->
          <tr>
            <td style="padding:28px 24px 24px 24px;">
              ${params.contentHtml}
            </td>
          </tr>

          <!-- Notă mod email (notificări vs tranzacțional) -->
          ${modeNoticeHtml}

          <!-- Footer legal obligatoriu RO/UE (GDPR) -->
          <tr>
            <td style="padding:14px 24px 20px 24px;border-top:1px solid #E2E8F0;background-color:#F1F5F9;font-size:11px;line-height:1.65;color:#64748B;">
              <p style="margin:0 0 8px 0;">
                <a href="${escapeHtml(termsUrl)}" style="color:#334155;text-decoration:underline;">Termeni și condiții</a>
                &nbsp;·&nbsp;
                <a href="${escapeHtml(privacyUrl)}" style="color:#334155;text-decoration:underline;">Politica de confidențialitate</a>
                &nbsp;·&nbsp;
                <a href="${escapeHtml(cookiesUrl)}" style="color:#334155;text-decoration:underline;">Politica de cookies</a>
              </p>
              <p style="margin:0 0 4px 0;color:#475569;">
                Operator: <strong>${escapeHtml(LEGAL_CONFIG.companyName)}</strong>, CUI <strong>${escapeHtml(LEGAL_CONFIG.cui)}</strong> (neînregistrată în scopuri de TVA), Nr. ORC <strong>${escapeHtml(LEGAL_CONFIG.regCom)}</strong>
              </p>
              <p style="margin:0 0 4px 0;">
                Sediu: ${escapeHtml(LEGAL_CONFIG.address)}
              </p>
              <p style="margin:0;">
                Email suport: <a href="mailto:${escapeHtml(LEGAL_CONFIG.contactEmail)}" style="color:#2563EB;text-decoration:underline;">${escapeHtml(LEGAL_CONFIG.contactEmail)}</a>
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

/**
 * Template generic de notificare Zoona (chat, reduceri preț, moderare, expirare, evaluări).
 */
export function buildZoonaEmailHtml(params: {
  heading: string;
  body: string;
  ctaLabel: string;
  ctaUrl: string;
  unsubscribeUrl: string;
  settingsUrl: string;
  appUrl?: string;
}): string {
  const heading = escapeHtml(params.heading);
  const body = escapeHtml(params.body);
  const ctaLabel = escapeHtml(params.ctaLabel);
  const ctaUrl = escapeHtml(params.ctaUrl);

  const contentHtml = `
    <h1 style="margin:0 0 12px 0;font-size:21px;line-height:1.3;font-weight:800;color:#0F172A;">${heading}</h1>
    <p style="margin:0 0 24px 0;font-size:15px;line-height:1.65;color:#334155;">${body}</p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
      <tr>
        <td align="center" bgcolor="#F97316" style="border-radius:12px;">
          <a href="${ctaUrl}" style="display:inline-block;padding:13px 24px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:12px;">${ctaLabel}</a>
        </td>
      </tr>
    </table>
  `;

  return wrapZoonaEmailLayout({
    title: params.heading,
    preheader: params.body,
    contentHtml,
    mode: 'notification',
    unsubscribeUrl: params.unsubscribeUrl,
    settingsUrl: params.settingsUrl,
    appUrl: params.appUrl,
  });
}

/**
 * 1. Template confirmare creare cont (în locul emailului implicit Firebase Auth).
 */
export function buildAccountVerificationEmailHtml(params: {
  userName?: string;
  verificationUrl: string;
  appUrl?: string;
}): string {
  const appUrl = (params.appUrl || getAppUrl()).replace(/\/+$/, '');
  const cleanName = (params.userName || '').trim();
  const greeting = cleanName ? `Salut, ${escapeHtml(cleanName)}!` : 'Salut!';
  const verifyUrl = escapeHtml(params.verificationUrl);
  const settingsUrl = escapeHtml(`${appUrl}/cont?tab=setari`);
  const termsUrl = escapeHtml(`${appUrl}/termeni`);
  const privacyUrl = escapeHtml(`${appUrl}/confidentialitate`);

  const contentHtml = `
    <p style="margin:0 0 8px 0;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#2563EB;">Bun venit pe Zoona</p>
    <h1 style="margin:0 0 14px 0;font-size:22px;line-height:1.3;font-weight:800;color:#0F172A;">${greeting} Confirmă-ți adresa de email</h1>
    <p style="margin:0 0 18px 0;font-size:15px;line-height:1.65;color:#334155;">
      Îți mulțumim că ți-ai creat cont pe <strong>Zoona.ro</strong>! Pentru a-ți securiza contul și a publica sau salva anunțuri fără griji, te rugăm să confirmi adresa de email apăsând butonul de mai jos:
    </p>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px 0;">
      <tr>
        <td align="center" bgcolor="#2563EB" style="border-radius:12px;">
          <a href="${verifyUrl}" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:12px;">Confirmă adresa de email</a>
        </td>
      </tr>
    </table>

    <p style="margin:0 0 8px 0;font-size:13px;line-height:1.55;color:#475569;">
      Dacă butonul nu funcționează, copiază și lipește linkul de mai jos în browser:
    </p>
    <p style="margin:0 0 18px 0;padding:10px 12px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;font-size:12px;line-height:1.5;color:#2563EB;word-break:break-all;">
      <a href="${verifyUrl}" style="color:#2563EB;text-decoration:underline;">${verifyUrl}</a>
    </p>

    <p style="margin:0 0 18px 0;font-size:13px;line-height:1.55;color:#64748B;">
      <strong>Valabilitate link:</strong> acest link de confirmare este valabil timp de <strong>24 de ore</strong> și poate fi utilizat o singură dată. Dacă a expirat, poți solicita un link nou direct din contul tău.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#EFF6FF;border:1px solid #BFDBFE;border-radius:12px;">
      <tr>
        <td style="padding:14px 16px;font-size:13px;line-height:1.6;color:#1E3A8A;">
          <p style="margin:0 0 6px 0;font-weight:700;color:#1E40AF;">Drepturile tale privind datele personale (GDPR)</p>
          <p style="margin:0 0 8px 0;">
            Îți poți actualiza datele, gestiona preferințele de notificări sau șterge definitiv contul oricând din <a href="${settingsUrl}" style="color:#2563EB;font-weight:700;text-decoration:underline;">Contul meu → Setări</a>.
          </p>
          <p style="margin:0;font-size:12px;color:#334155;">
            La crearea contului ai acceptat <a href="${termsUrl}" style="color:#2563EB;text-decoration:underline;">Termenii și condițiile</a> și <a href="${privacyUrl}" style="color:#2563EB;text-decoration:underline;">Politica de confidențialitate</a>.
          </p>
        </td>
      </tr>
    </table>
  `;

  return wrapZoonaEmailLayout({
    title: 'Confirmă-ți adresa de email — Bun venit pe Zoona',
    preheader: 'Confirmă adresa de email pentru a-ți activa complet contul Zoona.',
    contentHtml,
    mode: 'transactional',
    appUrl,
  });
}

/**
 * 2a. Template resetare parolă.
 */
export function buildPasswordResetEmailHtml(params: {
  resetUrl: string;
  requestedAt?: Date;
  appUrl?: string;
}): string {
  const appUrl = (params.appUrl || getAppUrl()).replace(/\/+$/, '');
  const resetUrl = escapeHtml(params.resetUrl);
  const timeLabel = escapeHtml(formatRomaniaDateTime(params.requestedAt || new Date()));

  const contentHtml = `
    <p style="margin:0 0 8px 0;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#2563EB;">Securitate cont</p>
    <h1 style="margin:0 0 14px 0;font-size:22px;line-height:1.3;font-weight:800;color:#0F172A;">Resetează parola contului tău Zoona</h1>
    <p style="margin:0 0 18px 0;font-size:15px;line-height:1.65;color:#334155;">
      Am primit o solicitare de resetare a parolei pentru contul tău Zoona pe data de <strong>${timeLabel}</strong>. Apasă butonul de mai jos pentru a alege o parolă nouă:
    </p>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px 0;">
      <tr>
        <td align="center" bgcolor="#F97316" style="border-radius:12px;">
          <a href="${resetUrl}" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:12px;">Resetează parola</a>
        </td>
      </tr>
    </table>

    <p style="margin:0 0 8px 0;font-size:13px;line-height:1.55;color:#475569;">
      Dacă butonul nu funcționează, copiază linkul următor în browser:
    </p>
    <p style="margin:0 0 18px 0;padding:10px 12px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;font-size:12px;line-height:1.5;color:#2563EB;word-break:break-all;">
      <a href="${resetUrl}" style="color:#2563EB;text-decoration:underline;">${resetUrl}</a>
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#FFFBEB;border:1px solid #FDE68A;border-radius:12px;">
      <tr>
        <td style="padding:14px 16px;font-size:13px;line-height:1.6;color:#92400E;">
          <p style="margin:0 0 4px 0;font-weight:700;color:#78350F;">Avertisment de securitate</p>
          <p style="margin:0;">
            Dacă nu ai solicitat resetarea parolei, poți ignora în siguranță acest email; contul tău rămâne protejat și parola nu va fi modificată. Linkul expiră automat după o oră.
          </p>
        </td>
      </tr>
    </table>
  `;

  return wrapZoonaEmailLayout({
    title: 'Resetează parola contului tău Zoona',
    preheader: 'Solicitare de resetare a parolei pentru contul tău Zoona.',
    contentHtml,
    mode: 'transactional',
    appUrl,
  });
}

/**
 * 2b. Template confirmare modificare parolă.
 */
export function buildPasswordChangedEmailHtml(params: {
  userName?: string;
  changedAt?: Date;
  appUrl?: string;
}): string {
  const appUrl = (params.appUrl || getAppUrl()).replace(/\/+$/, '');
  const cleanName = (params.userName || '').trim();
  const greeting = cleanName ? `Salut, ${escapeHtml(cleanName)},` : 'Salut,';
  const timeLabel = escapeHtml(formatRomaniaDateTime(params.changedAt || new Date()));
  const settingsUrl = escapeHtml(`${appUrl}/cont?tab=setari`);
  const supportEmail = escapeHtml(LEGAL_CONFIG.contactEmail);

  const contentHtml = `
    <p style="margin:0 0 8px 0;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#059669;">Confirmare securitate</p>
    <h1 style="margin:0 0 14px 0;font-size:22px;line-height:1.3;font-weight:800;color:#0F172A;">Parola contului tău Zoona a fost modificată</h1>
    <p style="margin:0 0 14px 0;font-size:15px;line-height:1.65;color:#334155;">
      ${greeting}
    </p>
    <p style="margin:0 0 18px 0;font-size:15px;line-height:1.65;color:#334155;">
      Îți confirmăm că parola asociată contului tău Zoona a fost schimbată cu succes la data de <strong>${timeLabel}</strong>.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px 0;background-color:#FEF2F2;border:1px solid #FECACA;border-radius:12px;">
      <tr>
        <td style="padding:14px 16px;font-size:13px;line-height:1.6;color:#991B1B;">
          <p style="margin:0 0 4px 0;font-weight:700;">Nu recunoști această acțiune?</p>
          <p style="margin:0;">
            Dacă nu ai modificat tu parola, te rugăm să ne contactezi imediat la <a href="mailto:${supportEmail}" style="color:#DC2626;font-weight:700;text-decoration:underline;">${supportEmail}</a> și să resetezi parola cât mai curând posibil.
          </p>
        </td>
      </tr>
    </table>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
      <tr>
        <td align="center" bgcolor="#2563EB" style="border-radius:12px;">
          <a href="${settingsUrl}" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:12px;">Verifică setările contului</a>
        </td>
      </tr>
    </table>
  `;

  return wrapZoonaEmailLayout({
    title: 'Parola contului tău Zoona a fost modificată',
    preheader: `Parola contului tău Zoona a fost modificată la ${formatRomaniaDateTime(params.changedAt || new Date())}.`,
    contentHtml,
    mode: 'transactional',
    appUrl,
  });
}

/**
 * 3. Template confirmare ștergere cont (GDPR complet).
 */
export function buildAccountDeletedEmailHtml(params: {
  userName?: string;
  email: string;
  deletedAt?: Date;
  appUrl?: string;
}): string {
  const appUrl = (params.appUrl || getAppUrl()).replace(/\/+$/, '');
  const cleanName = (params.userName || '').trim();
  const greeting = cleanName ? `Salut, ${escapeHtml(cleanName)},` : 'Salut,';
  const emailEscaped = escapeHtml(params.email);
  const timeLabel = escapeHtml(formatRomaniaDateTime(params.deletedAt || new Date()));
  const supportEmail = escapeHtml(LEGAL_CONFIG.contactEmail);

  const contentHtml = `
    <p style="margin:0 0 8px 0;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#475569;">Confirmare GDPR</p>
    <h1 style="margin:0 0 14px 0;font-size:22px;line-height:1.3;font-weight:800;color:#0F172A;">Confirmare ștergere cont Zoona</h1>
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.65;color:#334155;">
      ${greeting}
    </p>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.65;color:#334155;">
      Îți confirmăm că solicitarea de ștergere a contului Zoona asociat adresei <strong>${emailEscaped}</strong> a fost procesată definitiv la data de <strong>${timeLabel}</strong>.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 18px 0;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;">
      <tr>
        <td style="padding:16px 18px;font-size:13px;line-height:1.65;color:#334155;">
          <p style="margin:0 0 8px 0;font-weight:700;color:#0F172A;">Ce date au fost șterse definitiv:</p>
          <p style="margin:0 0 4px 0;">• Contul de autentificare și profilul tău personal (inclusiv datele de firmă, dacă au existat);</p>
          <p style="margin:0 0 4px 0;">• Toate anunțurile publicate, anunțurile salvate la favorite și căutările salvate;</p>
          <p style="margin:0 0 4px 0;">• Profilul tău de candidat / CV-ul și aplicările asociate din secțiunea Joburi;</p>
          <p style="margin:0;">• Subscripțiile pentru notificări Push și preferințele de comunicare pe email.</p>
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 18px 0;background-color:#EFF6FF;border:1px solid #BFDBFE;border-radius:12px;">
      <tr>
        <td style="padding:14px 16px;font-size:13px;line-height:1.6;color:#1E3A8A;">
          <p style="margin:0 0 4px 0;font-weight:700;color:#1E40AF;">Obligații legale fiscale (art. 17 alin. 3 lit. b GDPR)</p>
          <p style="margin:0;">
            Doar eventualele documente financiar-contabile aferente plăților efectuate pe platformă (în cazul în care au existat servicii de promovare plătite) se păstrează strict pe durata impusă de legislația fiscală și contabilă din România, fără a fi utilizate în alte scopuri.
          </p>
        </td>
      </tr>
    </table>

    <p style="margin:0;font-size:13px;line-height:1.6;color:#475569;">
      Pentru orice întrebare sau solicitare suplimentară legată de prelucrarea datelor tale personale, ne poți scrie oricând la <a href="mailto:${supportEmail}" style="color:#2563EB;font-weight:700;text-decoration:underline;">${supportEmail}</a>. Îți mulțumim că ai folosit Zoona!
    </p>
  `;

  return wrapZoonaEmailLayout({
    title: 'Confirmare ștergere cont Zoona',
    preheader: 'Contul tău Zoona și datele personale asociate au fost șterse definitiv.',
    contentHtml,
    mode: 'transactional',
    appUrl,
  });
}

/**
 * 4. Email vizual „Anunțuri noi în căutările tale salvate” (carduri cu poze, max 3, deschidere PWA).
 */
export function buildSavedSearchMatchesEmailHtml(params: {
  listings: SavedSearchEmailListing[];
  totalCount?: number;
  searchLabel?: string;
  unsubscribeUrl: string;
  settingsUrl?: string;
  appUrl?: string;
}): string {
  const appUrl = (params.appUrl || getAppUrl()).replace(/\/+$/, '');
  const totalCount = Math.max(params.totalCount ?? params.listings.length, params.listings.length);
  const visibleListings = params.listings.slice(0, 3);
  const remainingCount = Math.max(0, totalCount - 3);
  const searchLabel = (params.searchLabel || '').trim();

  const heading =
    totalCount === 1
      ? 'A apărut 1 anunț nou în căutările tale salvate'
      : `Au apărut ${totalCount} anunțuri noi în căutările tale salvate`;

  const subtitle = searchLabel
    ? `Potrivire nouă pentru căutarea ta „${escapeHtml(searchLabel)}”. Apasă pe orice anunț pentru a-l deschide direct pe Zoona.`
    : 'Iată cele mai recente anunțuri care se potrivesc filtrelor salvate de tine pe Zoona:';

  const cardsHtml = visibleListings
    .map((item) => {
      const cleanSlug = item.slug.replace(/^\/+/, '').replace(/^anunt\//, '');
      const listingUrl = `${appUrl}/anunt/${cleanSlug}?source=email`;
      const escapedUrl = escapeHtml(listingUrl);
      const escapedTitle = escapeHtml(item.title);
      const priceText = escapeHtml(formatListingPrice(item));
      const locationText = escapeHtml(formatListingLocation(item.city, item.county));
      const thumbRaw = (item.thumbnailUrl || '').trim();
      const thumbUrl = thumbRaw ? resolveAbsoluteUrl(thumbRaw, appUrl) : '';

      const imageCellHtml = thumbUrl
        ? `<a href="${escapedUrl}" style="display:block;text-decoration:none;">
             <img src="${escapeHtml(thumbUrl)}" alt="${escapedTitle}" width="112" height="88" style="display:block;width:112px;height:88px;object-fit:cover;border-radius:10px;border:1px solid #E2E8F0;background-color:#F1F5F9;" />
           </a>`
        : `<a href="${escapedUrl}" style="display:block;text-decoration:none;">
             <table role="presentation" width="112" height="88" cellspacing="0" cellpadding="0" border="0" style="width:112px;height:88px;background-color:#EFF6FF;border:1px solid #DBEAFE;border-radius:10px;">
               <tr>
                 <td align="center" valign="middle" style="font-size:12px;font-weight:700;color:#2563EB;padding:6px;">
                   Zoona<br/><span style="font-size:10px;font-weight:500;color:#64748B;">Fără poză</span>
                 </td>
               </tr>
             </table>
           </a>`;

      return `
        <tr>
          <td style="padding:0 0 12px 0;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #E2E8F0;border-radius:14px;background-color:#FFFFFF;">
              <tr>
                <td width="128" valign="top" style="padding:12px 0 12px 12px;width:128px;">
                  ${imageCellHtml}
                </td>
                <td valign="top" style="padding:12px 14px 12px 12px;">
                  <a href="${escapedUrl}" style="display:block;font-size:15px;line-height:1.35;font-weight:700;color:#0F172A;text-decoration:none;margin:0 0 6px 0;">
                    ${escapedTitle}
                  </a>
                  <p style="margin:0 0 6px 0;">
                    <span style="display:inline-block;background-color:#EFF6FF;color:#1D4ED8;font-size:14px;line-height:1.2;font-weight:800;padding:4px 10px;border-radius:8px;">
                      ${priceText}
                    </span>
                  </p>
                  <p style="margin:0;font-size:12px;line-height:1.4;color:#64748B;">
                    📍 ${locationText}
                  </p>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      `;
    })
    .join('');

  const ctaLabel =
    totalCount > 3
      ? `Vezi încă ${remainingCount} ${remainingCount === 1 ? 'anunț nou' : 'anunțuri noi'} din salvările tale →`
      : 'Vezi toate anunțurile din căutările tale salvate →';

  const savedSearchesUrl = `${appUrl}/cont?tab=salvari&highlight=new`;

  const contentHtml = `
    <p style="margin:0 0 6px 0;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#F97316;">Căutări salvate</p>
    <h1 style="margin:0 0 10px 0;font-size:21px;line-height:1.3;font-weight:800;color:#0F172A;">${escapeHtml(heading)}</h1>
    <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#475569;">${subtitle}</p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 10px 0;">
      ${cardsHtml}
    </table>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:8px;">
      <tr>
        <td align="center" bgcolor="#F97316" style="border-radius:12px;">
          <a href="${escapeHtml(savedSearchesUrl)}" style="display:block;padding:14px 20px;font-size:15px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:12px;text-align:center;">
            ${escapeHtml(ctaLabel)}
          </a>
        </td>
      </tr>
    </table>
  `;

  return wrapZoonaEmailLayout({
    title: heading,
    preheader:
      visibleListings.length > 0
        ? `${visibleListings[0].title} (${formatListingPrice(visibleListings[0])}) și alte anunțuri noi pe Zoona.`
        : heading,
    contentHtml,
    mode: 'notification',
    unsubscribeUrl: params.unsubscribeUrl,
    settingsUrl: params.settingsUrl || `${appUrl}/cont?tab=notificari`,
    appUrl,
  });
}

async function sendRawZoonaEmail(params: {
  to: string;
  subject: string;
  html: string;
  headers?: Record<string, string>;
}): Promise<EmailSendResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    console.info('[Zoona Email] RESEND_API_KEY not configured — email skipped:', params.subject);
    return { sent: false, skipped: true, reason: 'RESEND_API_KEY not configured' };
  }

  try {
    const resend = new Resend(apiKey);
    const result = await resend.emails.send({
      from: getResendFromEmail(),
      to: params.to,
      subject: params.subject,
      html: params.html,
      ...(params.headers ? { headers: params.headers } : {}),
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

export async function sendZoonaEmail(params: {
  to: string;
  subject: string;
  heading: string;
  body: string;
  ctaLabel: string;
  ctaPath: string;
  uid: string;
  category?: NotificationCategory;
}): Promise<EmailSendResult> {
  const baseUrl = getAppUrl();
  const ctaUrl = resolveAbsoluteUrl(params.ctaPath, baseUrl);
  const token = createUnsubscribeToken(params.uid, params.category);
  const unsubscribeUrl = `${baseUrl}/api/notifications/unsubscribe-email?token=${encodeURIComponent(token)}`;
  const settingsUrl = `${baseUrl}/cont?tab=notificari`;

  const html = buildZoonaEmailHtml({
    heading: params.heading,
    body: params.body,
    ctaLabel: params.ctaLabel,
    ctaUrl,
    unsubscribeUrl,
    settingsUrl,
    appUrl: baseUrl,
  });

  return sendRawZoonaEmail({
    to: params.to,
    subject: params.subject,
    html,
    headers: {
      'List-Unsubscribe': `<${unsubscribeUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  });
}

export async function sendSavedSearchMatchesEmail(params: {
  to: string;
  uid: string;
  listings: SavedSearchEmailListing[];
  totalCount?: number;
  searchLabel?: string;
  subject?: string;
}): Promise<EmailSendResult> {
  const baseUrl = getAppUrl();
  const token = createUnsubscribeToken(params.uid, 'saved_searches');
  const unsubscribeUrl = `${baseUrl}/api/notifications/unsubscribe-email?token=${encodeURIComponent(token)}`;
  const settingsUrl = `${baseUrl}/cont?tab=notificari`;
  const total = Math.max(params.totalCount ?? params.listings.length, params.listings.length);

  const subject =
    params.subject ||
    (total === 1 && params.listings[0]
      ? `Anunț nou în căutările tale salvate: ${params.listings[0].title}`
      : `${total} anunțuri noi în căutările tale salvate — Zoona`);

  const html = buildSavedSearchMatchesEmailHtml({
    listings: params.listings,
    totalCount: total,
    searchLabel: params.searchLabel,
    unsubscribeUrl,
    settingsUrl,
    appUrl: baseUrl,
  });

  return sendRawZoonaEmail({
    to: params.to,
    subject,
    html,
    headers: {
      'List-Unsubscribe': `<${unsubscribeUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  });
}

export async function sendAccountVerificationEmail(params: {
  to: string;
  userName?: string;
  verificationUrl: string;
}): Promise<EmailSendResult> {
  const html = buildAccountVerificationEmailHtml({
    userName: params.userName,
    verificationUrl: params.verificationUrl,
    appUrl: getAppUrl(),
  });

  return sendRawZoonaEmail({
    to: params.to,
    subject: 'Confirmă-ți adresa de email — Bun venit pe Zoona',
    html,
  });
}

export async function sendPasswordResetEmail(params: {
  to: string;
  resetUrl: string;
  requestedAt?: Date;
}): Promise<EmailSendResult> {
  const html = buildPasswordResetEmailHtml({
    resetUrl: params.resetUrl,
    requestedAt: params.requestedAt,
    appUrl: getAppUrl(),
  });

  return sendRawZoonaEmail({
    to: params.to,
    subject: 'Resetează parola contului tău Zoona',
    html,
  });
}

export async function sendPasswordChangedEmail(params: {
  to: string;
  userName?: string;
  changedAt?: Date;
}): Promise<EmailSendResult> {
  const html = buildPasswordChangedEmailHtml({
    userName: params.userName,
    changedAt: params.changedAt,
    appUrl: getAppUrl(),
  });

  return sendRawZoonaEmail({
    to: params.to,
    subject: 'Parola contului tău Zoona a fost modificată',
    html,
  });
}

export async function sendAccountDeletedEmail(params: {
  to: string;
  userName?: string;
  deletedAt?: Date;
}): Promise<EmailSendResult> {
  const html = buildAccountDeletedEmailHtml({
    userName: params.userName,
    email: params.to,
    deletedAt: params.deletedAt,
    appUrl: getAppUrl(),
  });

  return sendRawZoonaEmail({
    to: params.to,
    subject: 'Confirmare ștergere cont Zoona',
    html,
  });
}
