import { timingSafeEqual } from 'crypto';

export type AdminBotAuthResult =
  | { ok: true }
  | { ok: false; status: 401 | 503; error: string };

export function verifyAdminBotRequest(req: Request): AdminBotAuthResult {
  const expectedKey = (process.env.ZOONA_ADMIN_BOT_API_KEY || '').trim();
  if (!expectedKey) {
    return {
      ok: false,
      status: 503,
      error: 'Admin bot API key is not configured.',
    };
  }

  const authHeader =
    req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const providedKey = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (!providedKey) {
    return {
      ok: false,
      status: 401,
      error: 'Missing Bearer token.',
    };
  }

  const expectedBuf = Buffer.from(expectedKey, 'utf8');
  const providedBuf = Buffer.from(providedKey, 'utf8');

  if (expectedBuf.length !== providedBuf.length) {
    // Perform a dummy constant-time comparison on equal-length buffers before rejecting
    timingSafeEqual(expectedBuf, expectedBuf);
    return {
      ok: false,
      status: 401,
      error: 'Invalid API key.',
    };
  }

  if (!timingSafeEqual(providedBuf, expectedBuf)) {
    return {
      ok: false,
      status: 401,
      error: 'Invalid API key.',
    };
  }

  return { ok: true };
}
