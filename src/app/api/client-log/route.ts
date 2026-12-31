import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Temporary diagnostic beacon for Android native WebView debugging.
// Rate-limited per IP, strips query values, logs zero PII or tokens.
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 100;
const ipHits = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  if (ipHits.size > 500) {
    for (const [key, entry] of ipHits) {
      if (entry.resetAt <= now) ipHits.delete(key);
    }
  }
  const existing = ipHits.get(ip);
  if (!existing || existing.resetAt <= now) {
    ipHits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  existing.count += 1;
  return existing.count > MAX_PER_WINDOW;
}

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0]?.trim().slice(0, 64) || 'unknown';
  return req.headers.get('x-real-ip')?.trim().slice(0, 64) || 'unknown';
}

function sanitizeUrl(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  try {
    const u = new URL(raw, 'https://zoona.ro');
    const keys = Array.from(new Set(Array.from(u.searchParams.keys())))
      .slice(0, 12)
      .map((k) => k.replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 32))
      .filter(Boolean);
    const qs = keys.length > 0 ? '?' + keys.join('&') : '';
    const origin = u.origin === 'https://zoona.ro' ? '' : u.origin;
    return (origin + u.pathname.slice(0, 160) + qs).slice(0, 220);
  } catch {
    return raw.split(/[?#]/)[0].slice(0, 160);
  }
}

function redactSecrets(text: string): string {
  return text
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[jwt]')
    .replace(/ya29\.[A-Za-z0-9._-]{10,}/g, '[oauth_token]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]');
}

function clipStr(v: unknown, max = 220): string {
  if (typeof v !== 'string') return '';
  return redactSecrets(v).slice(0, max);
}

function clipNum(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  if (isRateLimited(ip)) {
    return NextResponse.json({ ok: false, error: 'rate_limited' }, { status: 429, headers: { 'Cache-Control': 'no-store' } });
  }

  let body: Record<string, unknown>;
  try {
    const text = await req.text();
    if (text.length > 8192) {
      return NextResponse.json({ ok: false, error: 'too_large' }, { status: 413, headers: { 'Cache-Control': 'no-store' } });
    }
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return NextResponse.json({ ok: false, error: 'invalid' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid_json' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const ua = (req.headers.get('user-agent') || '').slice(0, 180);
  const xrw = (req.headers.get('x-requested-with') || '').slice(0, 64);

  const entry: Record<string, unknown> = {
    sid: clipStr(body.sid, 24),
    seq: clipNum(body.seq),
    t: clipNum(body.t),
    ev: clipStr(body.ev, 48),
    url: sanitizeUrl(body.url),
    target: sanitizeUrl(body.target),
    nav: clipStr(body.nav, 32),
    msg: clipStr(body.msg, 400),
    src: sanitizeUrl(body.src),
    line: clipNum(body.line),
    col: clipNum(body.col),
    vis: clipStr(body.vis, 24),
    rs: clipStr(body.rs, 24),
    mem: clipNum(body.mem),
    dpr: clipNum(body.dpr),
    scr: clipStr(body.scr, 24),
    vw: clipStr(body.vw, 24),
    cap: typeof body.cap === 'boolean' ? body.cap : undefined,
    wv: typeof body.wv === 'boolean' ? body.wv : undefined,
    persisted: typeof body.persisted === 'boolean' ? body.persisted : undefined,
    bodyCh: clipNum(body.bodyCh),
    hasHeader: typeof body.hasHeader === 'boolean' ? body.hasHeader : undefined,
    hasMain: typeof body.hasMain === 'boolean' ? body.hasMain : undefined,
    // Auth & app version diagnostic fields
    provider: clipStr(body.provider, 24),
    step: clipStr(body.step, 48),
    method: clipStr(body.method, 64),
    opts: clipStr(body.opts, 300),
    shape: clipStr(body.shape, 300),
    code: clipStr(body.code, 80),
    err: clipStr(body.err, 600),
    httpStatus: clipNum(body.httpStatus),
    appVer: clipStr(body.appVer, 32),
    appBuild: clipStr(body.appBuild, 32),
    xrw: xrw || undefined,
    ua,
  };

  const compact: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(entry)) {
    if (v !== undefined && v !== null && v !== '') {
      compact[k] = v;
    }
  }

  console.log('ZOONA_CLIENT_LOG ' + JSON.stringify(compact));
  return NextResponse.json({ ok: true }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
}
