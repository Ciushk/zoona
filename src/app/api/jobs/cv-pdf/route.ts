import { NextResponse } from 'next/server';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { createR2Client, getR2Config, getR2OwnerPrefix } from '@/lib/r2';
import {
  cvPdfBelongsTo,
  isVerifiedEmployerServer,
  threadHasCandidateReply,
  validDocId,
} from '@/lib/jobs-cv-access-server';

export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  }

  const adminAuth = getAdminAuth();
  const db = getAdminDb();
  if (!adminAuth || !db) {
    return NextResponse.json({ error: 'Serviciu indisponibil.' }, { status: 500 });
  }

  let uid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ error: 'Sesiune invalidă.' }, { status: 401 });
  }

  const url = new URL(req.url);
  const key = (url.searchParams.get('key') || '').trim();
  const applicationId = (url.searchParams.get('applicationId') || '').trim();
  const threadId = (url.searchParams.get('threadId') || '').trim();

  if (!key || !key.startsWith('cvs/') || key.includes('..') ||
      (applicationId && !validDocId(applicationId)) || (threadId && !validDocId(threadId))) {
    return NextResponse.json({ error: 'Cheie fișier invalidă.' }, { status: 400 });
  }

  const ownerPrefix = getR2OwnerPrefix(uid);
  let authorized = key.startsWith(`cvs/${ownerPrefix}/`);

  // Acces din aplicare: doar candidatul și firma căreia i-a trimis aplicarea
  if (!authorized && applicationId) {
    const appSnap = await db.collection('job_applications').doc(applicationId).get();
    const a = appSnap.data();
    if (
      a &&
      validDocId(a.candidateUid) &&
      cvPdfBelongsTo(key, a.candidateUid) &&
      a.pdfKey === key
    ) {
      if (a.candidateUid === uid) {
        authorized = true;
      } else if (a.companyId === uid && validDocId(a.jobId)) {
        const job = await db.collection('jobs').doc(a.jobId).get();
        authorized = job.exists && job.data()?.companyId === uid;
      }
    }
  }

  // Acces din conversație: verificăm mesajele reale ale candidatului (D2)
  if (!authorized && threadId) {
    const threadSnap = await db.collection('job_threads').doc(threadId).get();
    const t = threadSnap.data();
    if (
      t &&
      t.companyId === uid &&
      validDocId(t.candidateUid) &&
      await isVerifiedEmployerServer(db, uid) &&
      await threadHasCandidateReply(db, threadSnap, uid)
    ) {
      const cvSnap = await db.collection('job_cvs').doc(t.candidateUid).get();
      const cv = cvSnap.data();
      if (
        cv &&
        cv.visibleToEmployers === true &&
        cv.pdfKey === key &&
        cvPdfBelongsTo(key, t.candidateUid)
      ) {
        authorized = true;
      }
    }
  }

  if (!authorized) {
    return NextResponse.json({ error: 'Acces refuzat.' }, { status: 403 });
  }

  const r2Cfg = getR2Config();
  if (!r2Cfg) {
    return NextResponse.json({ error: 'R2 neconfigurat.' }, { status: 500 });
  }

  try {
    const client = createR2Client();
    const signedUrl = await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: r2Cfg.bucketName, Key: key }),
      { expiresIn: 300 }
    );
    return NextResponse.json({ url: signedUrl });
  } catch (err) {
    console.error('[GET /api/jobs/cv-pdf] error:', err);
    return NextResponse.json({ error: 'Nu am putut genera linkul PDF.' }, { status: 500 });
  }
}
