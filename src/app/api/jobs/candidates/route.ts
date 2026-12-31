import { NextResponse } from 'next/server';
import { FieldPath } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import {
  candidateRepliedToCompany,
  isVerifiedEmployerServer,
  serializeCvForEmployer,
  validDocId,
} from '@/lib/jobs-cv-access-server';
import type { CandidateCV } from '@/lib/jobs-types';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers });
}

export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return json({ error: 'Autentificare necesară.' }, 401);

  const auth = getAdminAuth();
  const db = getAdminDb();
  if (!auth || !db) return json({ error: 'Serviciu indisponibil.' }, 500);

  let uid: string;
  try {
    uid = (await auth.verifyIdToken(token, true)).uid;
  } catch {
    return json({ error: 'Sesiune invalidă.' }, 401);
  }

  try {
    if (!(await isVerifiedEmployerServer(db, uid))) {
      return json({ error: 'Acces disponibil doar firmelor verificate CUI.' }, 403);
    }

    const url = new URL(req.url);
    const candidateUid = url.searchParams.get('uid');
    const cutoff = new Date();
    cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1);
    const cutoffIso = cutoff.toISOString();

    const discoverable = (d: FirebaseFirestore.DocumentSnapshot) => {
      const cv = d.data();
      return Boolean(cv && cv.visibleToEmployers === true &&
        String(cv.lastLoginAt || cv.updatedAt || '') > cutoffIso);
    };

    const serialize = async (d: FirebaseFirestore.DocumentSnapshot) => {
      const replied = await candidateRepliedToCompany(db, d.id, uid);
      return serializeCvForEmployer(d.data() as CandidateCV, d.id, replied);
    };

    if (candidateUid !== null) {
      if (!validDocId(candidateUid)) return json({ error: 'Candidat invalid.' }, 400);
      const d = await db.collection('job_cvs').doc(candidateUid).get();
      if (!d.exists || !discoverable(d)) return json({ error: 'CV indisponibil.' }, 404);
      return json({ candidates: [await serialize(d)], nextCursor: null });
    }

    const requested = Number(url.searchParams.get('limit') || '20');
    const pageSize = Number.isFinite(requested) ? Math.min(20, Math.max(1, Math.floor(requested))) : 20;
    const cursor = url.searchParams.get('cursor');
    if (cursor !== null && !validDocId(cursor)) return json({ error: 'Cursor invalid.' }, 400);

    let q: FirebaseFirestore.Query = db.collection('job_cvs')
      .where('visibleToEmployers', '==', true)
      .orderBy(FieldPath.documentId())
      .limit(pageSize + 1);
    if (cursor) q = q.startAfter(cursor);
    const snap = await q.get();
    const page = snap.docs.slice(0, pageSize);
    const candidates = await Promise.all(
      page.filter(d => d.id !== uid && discoverable(d)).map(serialize)
    );
    return json({
      candidates,
      nextCursor: snap.docs.length > pageSize ? page[page.length - 1].id : null,
    });
  } catch (err) {
    console.error('[GET /api/jobs/candidates] error:', err instanceof Error ? err.message : 'unknown');
    return json({ error: 'Nu am putut încărca CV-urile.' }, 500);
  }
}
