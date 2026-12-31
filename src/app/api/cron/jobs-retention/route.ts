import { NextResponse } from 'next/server';
import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getAdminDb } from '@/lib/firebase-admin';
import { JOBS_RETENTION_CONFIG } from '@/lib/jobs-retention-config';
import { createR2Client, getR2Config, getR2OwnerPrefix } from '@/lib/r2';

const DAY_MS = 24 * 60 * 60 * 1000;
const BATCH_LIMIT = 200;

/**
 * Cron zilnic pentru Zoona Joburi (protejat prin CRON_SECRET, idempotent, în loturi):
 * 1. Expiră joburile active al căror expiresAt <= acum.
 * 2. D1: Șterge automat aplicările (cvSnapshot, PDF R2, thread + mesaje) pentru joburile
 *    închise/expirate de mai mult de 90 de zile.
 * 3. D3: Dezactivează automat visibleToEmployers pe CV-urile fără logare de peste 12 luni.
 *
 * Suportă ?dryRun=1 pentru raportare fără ștergeri/modificări.
 */
export async function POST(req: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!cronSecret || provided !== cronSecret) {
    return NextResponse.json({ error: 'Acces neautorizat.' }, { status: 401 });
  }

  if (!JOBS_RETENTION_CONFIG.RETENTION_CLEANUP_ENABLED) {
    return NextResponse.json({
      ok: true,
      enabled: false,
      message: 'Retenția automată este dezactivată din configurație.',
    });
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: 'Firebase Admin indisponibil.' }, { status: 500 });
  }

  const url = new URL(req.url);
  let dryRun = url.searchParams.get('dryRun') === '1' || url.searchParams.get('dryRun') === 'true';
  try {
    const body = (await req.json().catch(() => null)) as { dryRun?: boolean } | null;
    if (body && body.dryRun === true) {
      dryRun = true;
    }
  } catch {
    // ignore empty body
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const retentionCutoffIso = new Date(
    nowMs - JOBS_RETENTION_CONFIG.APPLICATION_RETENTION_DAYS * DAY_MS
  ).toISOString();
  const cvInactivityCutoffIso = new Date(
    nowMs - JOBS_RETENTION_CONFIG.CV_INACTIVITY_MONTHS * 30 * DAY_MS
  ).toISOString();

  // 1. Joburi active expirate
  const expiredActiveSnap = await db
    .collection('jobs')
    .where('status', '==', 'active')
    .where('expiresAt', '<=', nowIso)
    .limit(BATCH_LIMIT)
    .get();

  let jobsExpiredCount = expiredActiveSnap.size;
  if (!dryRun && expiredActiveSnap.size > 0) {
    const batch = db.batch();
    for (const d of expiredActiveSnap.docs) {
      batch.update(d.ref, {
        status: 'expired',
        closedAt: nowIso,
        updatedAt: nowIso,
      });
    }
    await batch.commit();
  }

  // 2. D1: Joburi închise/expirate de > 90 de zile -> ștergere aplicări, thread-uri, mesaje, PDF-uri atașate aplicării
  const [oldClosedSnap, oldExpiredSnap] = await Promise.all([
    db
      .collection('jobs')
      .where('status', '==', 'closed')
      .where('closedAt', '<=', retentionCutoffIso)
      .limit(50)
      .get(),
    db
      .collection('jobs')
      .where('status', '==', 'expired')
      .where('closedAt', '<=', retentionCutoffIso)
      .limit(50)
      .get(),
  ]);

  const eligibleJobIds = new Set<string>();
  for (const d of [...oldClosedSnap.docs, ...oldExpiredSnap.docs]) {
    eligibleJobIds.add(d.id);
  }

  let d1ApplicationsCount = 0;
  let d1ThreadsCount = 0;
  let d1MessagesCount = 0;
  let d1PdfsDeleted = 0;
  const r2Cfg = getR2Config();
  const r2Client = r2Cfg && !dryRun ? createR2Client() : null;

  for (const jobId of eligibleJobIds) {
    const appsSnap = await db
      .collection('job_applications')
      .where('jobId', '==', jobId)
      .limit(BATCH_LIMIT)
      .get();

    d1ApplicationsCount += appsSnap.size;

    const threadsSnap = await db
      .collection('job_threads')
      .where('jobId', '==', jobId)
      .limit(BATCH_LIMIT)
      .get();

    d1ThreadsCount += threadsSnap.size;

    for (const tDoc of threadsSnap.docs) {
      const msgsSnap = await tDoc.ref.collection('messages').limit(500).get();
      d1MessagesCount += msgsSnap.size;
      if (!dryRun) {
        if (msgsSnap.size > 0) {
          const messageBatch = db.batch();
          for (const m of msgsSnap.docs) messageBatch.delete(m.ref);
          await messageBatch.commit();
        }
        if (msgsSnap.size < 500) {
          await tDoc.ref.delete();
        } else {
          const remaining = await tDoc.ref.collection('messages').limit(1).get();
          if (remaining.empty) await tDoc.ref.delete();
        }
      }
    }

    if (!dryRun && appsSnap.size > 0) {
      const batch = db.batch();
      for (const aDoc of appsSnap.docs) {
        const pdfKey = aDoc.data()?.pdfKey as string | undefined;
        // Ștergem PDF-ul din R2 doar dacă nu mai este referențiat de CV-ul activ din profil
        if (pdfKey && r2Client && r2Cfg) {
          const candUid = aDoc.data()?.candidateUid as string | undefined;
          const cvDoc = candUid ? await db.collection('job_cvs').doc(candUid).get() : null;
          const stillInProfile = cvDoc?.exists && cvDoc.data()?.pdfKey === pdfKey;
          const ownedByCandidate = Boolean(
            candUid && !pdfKey.includes('..') &&
            pdfKey.startsWith('cvs/' + getR2OwnerPrefix(candUid) + '/')
          );
          if (!stillInProfile && ownedByCandidate) {
            await r2Client
              .send(new DeleteObjectCommand({ Bucket: r2Cfg.bucketName, Key: pdfKey }))
              .then(() => {
                d1PdfsDeleted += 1;
              })
              .catch(() => {});
          }
        }
        batch.delete(aDoc.ref);
      }
      await batch.commit();
    }
  }

  // 3. D3: Dezactivare vizibilitate CV după 12 luni fără logare
  const visibleCvsSnap = await db
    .collection('job_cvs')
    .where('visibleToEmployers', '==', true)
    .limit(BATCH_LIMIT)
    .get();

  const inactiveCvs = visibleCvsSnap.docs.filter((d) => {
    const last = String(d.data()?.lastLoginAt || d.data()?.updatedAt || '');
    return Boolean(last && last <= cvInactivityCutoffIso);
  });

  if (!dryRun && inactiveCvs.length > 0) {
    const batch = db.batch();
    for (const d of inactiveCvs) {
      batch.update(d.ref, {
        visibleToEmployers: false,
        updatedAt: nowIso,
      });
    }
    await batch.commit();
  }

  const summary = {
    ok: true,
    dryRun,
    executedAt: nowIso,
    config: JOBS_RETENTION_CONFIG,
    jobsExpiredCount,
    d1: {
      eligibleJobs: eligibleJobIds.size,
      applicationsAffected: d1ApplicationsCount,
      threadsAffected: d1ThreadsCount,
      messagesAffected: d1MessagesCount,
      pdfsDeleted: d1PdfsDeleted,
    },
    d3: {
      inactiveCvsTurnedOff: inactiveCvs.length,
    },
  };

  console.log('[cron/jobs-retention]', JSON.stringify(summary));
  return NextResponse.json(summary);
}
