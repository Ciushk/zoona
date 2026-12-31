import type { Firestore } from 'firebase-admin/firestore';
import { getR2OwnerPrefix } from '@/lib/r2';
import type { CandidateCV } from '@/lib/jobs-types';

export function validDocId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 500 &&
    !value.includes('/') && value !== '.' && value !== '..';
}

export function cvPdfBelongsTo(key: unknown, candidateUid: string): key is string {
  return typeof key === 'string' && !key.includes('..') &&
    key.startsWith('cvs/' + getR2OwnerPrefix(candidateUid) + '/');
}

export async function isVerifiedEmployerServer(db: Firestore, uid: string): Promise<boolean> {
  const snap = await db.collection('users').doc(uid).get();
  const u = snap.data();
  return Boolean(
    u &&
    u.accountType === 'business' &&
    u.businessProfile?.verificationStatus === 'verified' &&
    u.banned !== true &&
    u.chatSuspended !== true
  );
}

/** Only an immutable message actually sent by the candidate unlocks contact details. */
export async function threadHasCandidateReply(
  db: Firestore,
  thread: FirebaseFirestore.DocumentSnapshot,
  companyId: string
): Promise<boolean> {
  const t = thread.data();
  if (!t || t.companyId !== companyId || !validDocId(t.candidateUid) || t.candidateUid === companyId) {
    return false;
  }
  const replies = await thread.ref
    .collection('messages')
    .where('senderUid', '==', t.candidateUid)
    .where('type', 'in', ['text', 'application'])
    .limit(20)
    .get();

  for (const message of replies.docs) {
    const m = message.data();
    if (m.type === 'text' && typeof m.text === 'string' && m.text.trim().length > 0) {
      return true;
    }
    if (m.type === 'application' && validDocId(m.applicationId)) {
      if (await companyApplicationForCandidate(db, m.applicationId, companyId, t.candidateUid)) {
        return true;
      }
    }
  }
  return false;
}

export async function companyApplicationForCandidate(
  db: Firestore,
  applicationId: string,
  companyId: string,
  candidateUid: string
): Promise<FirebaseFirestore.DocumentData | null> {
  if (!validDocId(applicationId)) return null;
  const snap = await db.collection('job_applications').doc(applicationId).get();
  const a = snap.data();
  if (!a || a.companyId !== companyId || a.candidateUid !== candidateUid || !validDocId(a.jobId)) {
    return null;
  }
  const job = await db.collection('jobs').doc(a.jobId).get();
  if (!job.exists || job.data()?.companyId !== companyId) return null;
  return a;
}

export async function candidateRepliedToCompany(
  db: Firestore,
  candidateUid: string,
  companyId: string
): Promise<boolean> {
  const threads = await db
    .collection('job_threads')
    .where('candidateUid', '==', candidateUid)
    .where('companyId', '==', companyId)
    .limit(20)
    .get();
  for (const thread of threads.docs) {
    if (await threadHasCandidateReply(db, thread, companyId)) return true;
  }
  return false;
}

/** Allowlist: unknown/future fields never leave the server through discovery. */
export function serializeCvForEmployer(cv: CandidateCV, candidateUid: string, replied: boolean) {
  const p = cv.personal || ({} as CandidateCV['personal']);
  const arr = <T,>(v: T[] | undefined): T[] => Array.isArray(v) ? v : [];
  return {
    uid: candidateUid,
    personal: {
      fullName: p.fullName || '',
      title: p.title || '',
      phone: replied ? (p.phone || '') : '',
      email: replied ? (p.email || '') : '',
      city: p.city || '',
      county: p.county || '',
      availability: p.availability || 'Imediat',
    },
    summary: cv.summary || '',
    experience: arr(cv.experience).map(e => ({
      id: e.id, role: e.role, company: e.company, city: e.city,
      startDate: e.startDate, endDate: e.endDate, current: e.current,
      description: e.description,
    })),
    education: arr(cv.education).map(e => ({
      id: e.id, degree: e.degree, period: e.period,
    })),
    skills: arr(cv.skills).filter(x => typeof x === 'string'),
    languages: arr(cv.languages).map(l => ({ language: l.language, level: l.level })),
    drivingLicenses: arr(cv.drivingLicenses).filter(x => typeof x === 'string'),
    certifications: arr(cv.certifications).filter(x => typeof x === 'string'),
    pdfKey: replied && cvPdfBelongsTo(cv.pdfKey, candidateUid) ? cv.pdfKey : null,
    pdfName: replied && cvPdfBelongsTo(cv.pdfKey, candidateUid) ? (cv.pdfName || null) : null,
    visibleToEmployers: cv.visibleToEmployers === true,
    contactUnlocked: replied,
    updatedAt: cv.updatedAt || null,
  };
}
