import crypto from 'node:crypto';
import { S3Client } from '@aws-sdk/client-s3';

export function getR2OwnerPrefix(uid: string): string {
  const secret =
    process.env.R2_SECRET_ACCESS_KEY ||
    process.env.ZOONA_R2_SECRET_ACCESS_KEY ||
    'zoona-r2-owner-salt';
  const hash = crypto.createHmac('sha256', secret).update(uid).digest('hex').slice(0, 16);
  return `u-${hash}`;
}

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
}

export function getR2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim() || '';
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() || '';
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() || '';
  const bucketName = process.env.R2_BUCKET_NAME?.trim() || '';
  const publicUrl = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL?.trim() || '').replace(/\/+$/, '');

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName || !publicUrl) {
    return null;
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl,
  };
}

export function isR2Configured(): boolean {
  return getR2Config() !== null;
}

export function createR2Client(): S3Client {
  const cfg = getR2Config();
  if (!cfg) {
    throw new Error('Cloudflare R2 nu este configurat în variabilele de mediu.');
  }

  return new S3Client({
    region: 'auto',
    endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
}

export function extractR2KeyFromUrl(rawUrl: string): string | null {
  const cfg = getR2Config();
  if (!cfg || !rawUrl) return null;

  try {
    const parsed = new URL(rawUrl);
    const publicBase = new URL(cfg.publicUrl);
    if (parsed.origin !== publicBase.origin) {
      return null;
    }

    const basePath = publicBase.pathname.replace(/\/+$/, '');
    let pathname = parsed.pathname;
    if (basePath && pathname.startsWith(basePath)) {
      pathname = pathname.slice(basePath.length);
    }

    const key = pathname.replace(/^\/+/, '');
    return key || null;
  } catch {
    return null;
  }
}
