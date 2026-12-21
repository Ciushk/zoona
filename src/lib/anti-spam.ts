import { normalizeRo } from './diacritics';

export const CHAT_SAFETY_WARNING_TEXT =
  'Atenție: Zoona nu oferă livrare sau plată prin link. Nu introduce datele cardului pe linkuri primite în chat și nu trimite bani în avans.';

export const CHAT_REPORT_REASONS = [
  'Link fals de plată / curier',
  'Cere mutare pe WhatsApp / Telegram',
  'Spam / bot',
  'Comportament abuziv',
] as const;

export type ChatReportReason = (typeof CHAT_REPORT_REASONS)[number];

export const ANTI_SPAM_LIMITS = {
  NEW_ACCOUNT_AGE_MS: 7 * 24 * 60 * 60 * 1000,
  NEW_ACCOUNT_MAX_CONVS_PER_HOUR: 5,
  NEW_ACCOUNT_MAX_MSGS_PER_HOUR: 30,
  OLD_ACCOUNT_MAX_CONVS_PER_HOUR: 15,
  COPY_PASTE_MIN_LENGTH: 26, // strictly > 25 chars
  COPY_PASTE_DISTINCT_SELLERS_THRESHOLD: 3,
  COPY_PASTE_WINDOW_MS: 60 * 60 * 1000,
  RATE_WINDOW_MS: 60 * 60 * 1000,
  SPAM_STRIKES_SUSPEND_THRESHOLD: 2,
  USER_REPORTS_24H_SUSPEND_THRESHOLD: 2,
  USER_REPORTS_TOTAL_SUSPEND_THRESHOLD: 3,
  PHONE_REVEAL_MAX_PER_HOUR: 15,
} as const;

const SHORTENER_HOSTS = new Set([
  'bit.ly',
  'tinyurl.com',
  'cutt.ly',
  'rb.gy',
  'shorturl.at',
  't.co',
  'is.gd',
]);

const EXTERNAL_PHISHING_URL_KEYWORDS = [
  'fancourier',
  'sameday',
  'cargus',
  'dpd',
  'posta',
  'olx',
  'zoona-',
  'livrare',
  'curier',
  'plata',
  'pay',
  'card',
  'receive',
  'confirm-order',
];

const SCAM_PHRASES: { phrase: string; regex?: RegExp }[] = [
  { phrase: 'am platit deja' },
  { phrase: 'primesti banii pe card' },
  { phrase: 'intra pe link sa confirmi' },
  { phrase: 'confirma plata' },
  { phrase: 'datele cardului' },
  { phrase: 'cod cvv' },
  { phrase: 'cvv', regex: /\bcvv\b/i },
  { phrase: 'soldul cardului' },
  { phrase: 'trimit curierul sa ridice' },
  { phrase: 'livrare olx' },
  { phrase: 'livrare zoona' },
];

const WARNING_KEYWORDS: { label: string; regex: RegExp }[] = [
  { label: 'whatsapp', regex: /\bwhats\s*app\b|\bwa\.me\b/i },
  { label: 'telegram', regex: /\btelegram\b|\bt\.me\b/i },
  { label: 'viber', regex: /\bviber\b/i },
  { label: 'iban', regex: /\bRO\d{2}\s?[A-Z0-9]{4}(?:\s?[A-Z0-9]{4}){3,5}\b/i },
  { label: 'avans', regex: /\bavans\b/i },
  { label: 'transfer bancar', regex: /\btransfer\s+bancar\b/i },
  { label: 'curier', regex: /\bcurier(?:ul|ului|at)?\b/i },
];

// Matches http(s)://..., www...., or bare domain.tld/path (including shorteners/messengers)
const URL_DETECTION_REGEX =
  /(?:https?:\/\/[^\s<>()]+|\bwww\.[^\s<>()]+|\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:ro|com|net|org|info|io|co|me|ly|gy|at|gd|eu|xyz|top|online|site|shop|click|link|app|pay|pro|cc|biz)(?:\/[^\s<>()]*)?)/gi;

export interface ChatSpamAnalysis {
  blocked: boolean;
  reason?: string;
  reasonCode?: 'shortened_url' | 'phishing_link' | 'scam_phrase';
  safetyWarning: boolean;
  warningReasons: string[];
}

function cleanTrailingPunctuation(raw: string): string {
  return raw.replace(/[.,;:!?)'"\]]+$/, '');
}

function parseUrlHostAndFull(rawUrl: string): { host: string; normalizedFull: string } | null {
  const cleaned = cleanTrailingPunctuation(rawUrl.trim());
  if (!cleaned) return null;
  // Ignore email addresses matched as domain (handled by caller check too)
  const withProto = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
  try {
    const parsed = new URL(withProto);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (!host || !host.includes('.')) return null;
    const normalizedFull = normalizeRo(`${host}${parsed.pathname}${parsed.search}`).toLowerCase();
    return { host, normalizedFull };
  } catch {
    return null;
  }
}

export function extractExternalUrls(text: string): { host: string; normalizedFull: string; raw: string }[] {
  const results: { host: string; normalizedFull: string; raw: string }[] = [];
  let match: RegExpExecArray | null;
  const regex = new RegExp(URL_DETECTION_REGEX.source, 'gi');

  while ((match = regex.exec(text)) !== null) {
    const startIdx = match.index;
    // Skip if preceded immediately by '@' (part of an email address)
    if (startIdx > 0 && text[startIdx - 1] === '@') {
      continue;
    }
    const raw = cleanTrailingPunctuation(match[0]);
    const parsed = parseUrlHostAndFull(raw);
    if (!parsed) continue;
    results.push({ ...parsed, raw });
  }
  return results;
}

function isZoonaHost(host: string): boolean {
  return host === 'zoona.ro' || host.endsWith('.zoona.ro');
}

function isShortenerHost(host: string): boolean {
  if (SHORTENER_HOSTS.has(host)) return true;
  for (const shortener of SHORTENER_HOSTS) {
    if (host.endsWith(`.${shortener}`)) return true;
  }
  return false;
}

/**
 * Motor determinist anti-spam și anti-țepe adaptat fraudelor reale din România.
 * 100% determinist (fără API-uri externe / AI).
 */
export function analyzeChatMessage(rawText: string): ChatSpamAnalysis {
  const text = (rawText || '').trim();
  const normalized = normalizeRo(text);
  const urls = extractExternalUrls(text);

  // 1. Hard block: linkuri scurtate / redirecționare
  for (const u of urls) {
    if (isShortenerHost(u.host)) {
      return {
        blocked: true,
        reasonCode: 'shortened_url',
        reason: `Link scurtat / de redirecționare blocat (${u.host})`,
        safetyWarning: false,
        warningReasons: [],
      };
    }
  }

  // 2. Hard block: linkuri externe care imită curieri, bănci, OLX/Zoona sau platforme de plată
  for (const u of urls) {
    if (isZoonaHost(u.host)) continue;
    for (const kw of EXTERNAL_PHISHING_URL_KEYWORDS) {
      if (u.normalizedFull.includes(kw)) {
        return {
          blocked: true,
          reasonCode: 'phishing_link',
          reason: `Link suspect de curierat/plată pe domeniu extern (${u.host} · „${kw}”)`,
          safetyWarning: false,
          warningReasons: [],
        };
      }
    }
  }

  // 3. Hard block: fraze clasice de țeapă cu cardul / transfer fals
  for (const item of SCAM_PHRASES) {
    const matched = item.regex
      ? item.regex.test(normalized)
      : normalized.includes(item.phrase);
    if (matched) {
      return {
        blocked: true,
        reasonCode: 'scam_phrase',
        reason: `Formulare asociată cu tentative de fraudă detectată („${item.phrase}”)`,
        safetyWarning: false,
        warningReasons: [],
      };
    }
  }

  // 4. Soft warning: WhatsApp / Telegram / Viber / IBAN / link extern permis / avans / transfer bancar / curier
  const warningReasons: string[] = [];

  for (const wk of WARNING_KEYWORDS) {
    if (wk.regex.test(normalized) || (wk.label === 'iban' && wk.regex.test(text))) {
      warningReasons.push(wk.label);
    }
  }

  const hasAllowedExternalUrl = urls.some((u) => !isZoonaHost(u.host));
  if (hasAllowedExternalUrl && !warningReasons.includes('external_url')) {
    warningReasons.push('external_url');
  }

  return {
    blocked: false,
    safetyWarning: warningReasons.length > 0,
    warningReasons,
  };
}

/**
 * Calculează un hash simplu determinist pentru detecția boților copy-paste
 * (text normalizat fără spații/semne de punctuație, doar pentru mesaje > 25 caractere).
 */
export function computeCopyPasteHash(rawText: string): string | null {
  const compact = normalizeRo(rawText || '').replace(/[^a-z0-9]/g, '');
  if (compact.length <= 25) return null;

  // Deterministic 64-bit FNV-1a style dual-lane hash (works in both Node & Edge/Browser without crypto import)
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < compact.length; i++) {
    const code = compact.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}
