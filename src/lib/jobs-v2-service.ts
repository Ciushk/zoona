import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  increment,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { JOBS_RETENTION_CONFIG } from './jobs-retention-config';
import {
  computeCvCompletion,
  type CandidateCV,
  type JobAlertItem,
  type JobAppStatus,
  type JobApplicationDoc,
  type JobCompany,
  type JobListing,
  type JobMessage,
  type JobThread,
  type SavedJobItem,
} from './jobs-types';
import type { JobProfile } from './types';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = stripUndefined(v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out;
}

/**
 * D2: Când un angajator vizualizează un CV vizibil (în afara unei aplicări),
 * telefonul, emailul și CV-ul PDF rămân ascunse până când candidatul răspunde firmei.
 */
export function maskCvForPublicDiscovery(
  cv: CandidateCV,
  candidateHasReplied: boolean
): CandidateCV {
  if (!JOBS_RETENTION_CONFIG.HIDE_CONTACT_ON_PUBLIC_CV_UNTIL_REPLY || candidateHasReplied) {
    return cv;
  }
  return {
    ...cv,
    personal: {
      ...cv.personal,
      phone: '',
      email: '',
    },
    pdfKey: null,
    pdfName: null,
  };
}

// ---------- JOBS ----------

export async function fetchActiveJobs(maxItems = 50): Promise<JobListing[]> {
  if (!db) return [];
  const snap = await getDocs(
    query(
      collection(db, 'jobs'),
      where('status', '==', 'active'),
      orderBy('publishedAt', 'desc'),
      limit(maxItems)
    )
  );
  return snap.docs.map((d) => ({ ...(d.data() as JobListing), id: d.id }));
}

export async function fetchJobById(jobId: string): Promise<JobListing | null> {
  if (!db || !jobId) return null;
  const snap = await getDoc(doc(db, 'jobs', jobId));
  return snap.exists() ? ({ ...(snap.data() as JobListing), id: snap.id }) : null;
}

export async function fetchCompanyJobs(companyId: string): Promise<JobListing[]> {
  if (!db || !companyId) return [];
  const snap = await getDocs(
    query(
      collection(db, 'jobs'),
      where('companyId', '==', companyId),
      orderBy('updatedAt', 'desc'),
      limit(100)
    )
  );
  return snap.docs.map((d) => ({ ...(d.data() as JobListing), id: d.id }));
}

export async function saveJobListing(job: JobListing): Promise<void> {
  if (!db) throw new Error('Firestore indisponibil.');
  await setDoc(
    doc(db, 'jobs', job.id),
    stripUndefined(job as unknown as Record<string, unknown>),
    { merge: true }
  );
}

export async function updateJobStatus(
  jobId: string,
  status: JobListing['status'],
  extra?: Partial<JobListing>
): Promise<void> {
  if (!db) throw new Error('Firestore indisponibil.');
  const nowIso = new Date().toISOString();
  const patch: Record<string, unknown> = {
    status,
    updatedAt: nowIso,
    ...(extra || {}),
  };
  if (status === 'closed' || status === 'expired') {
    patch.closedAt = nowIso;
  }
  if (status === 'active') {
    patch.closedAt = null;
    patch.publishedAt = nowIso;
    patch.expiresAt = new Date(
      Date.now() + JOBS_RETENTION_CONFIG.JOB_FREE_DURATION_DAYS * 24 * 60 * 60 * 1000
    ).toISOString();
  }
  await updateDoc(doc(db, 'jobs', jobId), stripUndefined(patch));
}

// ---------- COMPANY ----------

export async function fetchJobCompany(companyId: string): Promise<JobCompany | null> {
  if (!db || !companyId) return null;
  try {
    const snap = await getDoc(doc(db, 'job_companies', companyId));
    return snap.exists() ? ({ ...(snap.data() as JobCompany), id: snap.id }) : null;
  } catch {
    return null;
  }
}

export async function saveJobCompany(company: JobCompany): Promise<void> {
  if (!db) throw new Error('Firestore indisponibil.');
  await setDoc(
    doc(db, 'job_companies', company.id),
    stripUndefined(company as unknown as Record<string, unknown>),
    { merge: true }
  );
}

// ---------- CANDIDATE CV (/cont/cv) ----------

function convertLegacyProfileToCandidateCv(legacy: JobProfile): CandidateCV {
  const nowIso = new Date().toISOString();
  const base: CandidateCV = {
    uid: legacy.uid,
    personal: {
      fullName: legacy.fullName || '',
      title: legacy.desiredTitle || '',
      phone: legacy.phone || '',
      email: legacy.email || '',
      city: legacy.city || '',
      county: legacy.county || '',
      availability: legacy.availability || 'Imediat',
    },
    summary: legacy.summary || '',
    experience: legacy.experience || [],
    education: legacy.education || [],
    skills: legacy.skills || [],
    languages: legacy.languages || [],
    drivingLicenses: legacy.drivingLicenses || [],
    certifications: legacy.certifications || [],
    pdfKey: legacy.cvPdfKey || null,
    pdfName: legacy.cvPdfName || null,
    // REGULĂ GDPR: dezactivat implicit pentru toată lumea
    visibleToEmployers: false,
    lastLoginAt: nowIso,
    completionPercent: 0,
    createdAt: legacy.createdAt || nowIso,
    updatedAt: legacy.updatedAt || nowIso,
  };
  base.completionPercent = computeCvCompletion(base).percent;
  return base;
}

/** Descoperire CV-uri: mascarea datelor de contact se face exclusiv pe server. */
export async function fetchDiscoverableCvs(options?: {
  uid?: string;
  cursor?: string | null;
  limit?: number;
}): Promise<{ candidates: CandidateCV[]; nextCursor: string | null }> {
  const user = auth?.currentUser;
  if (!user) throw new Error('Autentificare necesară.');
  const params = new URLSearchParams();
  if (options?.uid) params.set('uid', options.uid);
  if (options?.cursor) params.set('cursor', options.cursor);
  if (options?.limit) params.set('limit', String(options.limit));
  const token = await user.getIdToken();
  const response = await fetch('/api/jobs/candidates?' + params.toString(), {
    headers: { Authorization: 'Bearer ' + token },
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Nu am putut încărca CV-urile candidaților.');
  return (await response.json()) as { candidates: CandidateCV[]; nextCursor: string | null };
}

export async function fetchCandidateCv(uid: string): Promise<CandidateCV | null> {
  if (!db || !uid) return null;
  try {
    const currentUid = auth?.currentUser?.uid;
    if (currentUid && currentUid !== uid) {
      try {
        const result = await fetchDiscoverableCvs({ uid });
        return result.candidates[0] || null;
      } catch {
        // Adminul păstrează accesul existent; regulile Firestore resping orice alt utilizator.
        const user = await getDoc(doc(db, 'users', currentUid));
        if (user.data()?.role !== 'admin') return null;
      }
    }
    const snap = await getDoc(doc(db, 'job_cvs', uid));
    if (snap.exists()) {
      const data = snap.data() as CandidateCV;
      return {
        ...data,
        uid,
        visibleToEmployers: Boolean(data.visibleToEmployers === true),
      };
    }
    // Fallback read-only din vechea colecție jobProfiles dacă există
    const legacySnap = await getDoc(doc(db, 'jobProfiles', uid));
    if (legacySnap.exists()) {
      return convertLegacyProfileToCandidateCv(legacySnap.data() as JobProfile);
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveCandidateCv(cv: CandidateCV): Promise<CandidateCV> {
  if (!db) throw new Error('Firestore indisponibil.');
  const nowIso = new Date().toISOString();
  const { percent } = computeCvCompletion(cv);
  const normalized: CandidateCV = {
    ...cv,
    visibleToEmployers: Boolean(cv.visibleToEmployers === true),
    lastLoginAt: nowIso,
    completionPercent: percent,
    updatedAt: nowIso,
    createdAt: cv.createdAt || nowIso,
  };
  await setDoc(
    doc(db, 'job_cvs', cv.uid),
    stripUndefined(normalized as unknown as Record<string, unknown>),
    { merge: true }
  );
  return normalized;
}

export async function deleteCandidateCv(uid: string): Promise<void> {
  if (!db) throw new Error('Firestore indisponibil.');
  await deleteDoc(doc(db, 'job_cvs', uid));
}

// ---------- APPLICATIONS & THREADS ----------

export function makeJobAppId(jobId: string, candidateUid: string): string {
  return `${jobId}_${candidateUid}`;
}

export async function fetchApplicationForJob(
  jobId: string,
  candidateUid: string
): Promise<JobApplicationDoc | null> {
  if (!db || !jobId || !candidateUid) return null;
  try {
    const snap = await getDoc(doc(db, 'job_applications', makeJobAppId(jobId, candidateUid)));
    return snap.exists() ? (snap.data() as JobApplicationDoc) : null;
  } catch {
    return null;
  }
}

export async function fetchMyApplications(candidateUid: string): Promise<JobApplicationDoc[]> {
  if (!db || !candidateUid) return [];
  const snap = await getDocs(
    query(
      collection(db, 'job_applications'),
      where('candidateUid', '==', candidateUid),
      orderBy('createdAt', 'desc'),
      limit(100)
    )
  );
  return snap.docs.map((d) => d.data() as JobApplicationDoc);
}

export async function fetchEmployerApplications(companyId: string): Promise<JobApplicationDoc[]> {
  if (!db || !companyId) return [];
  const snap = await getDocs(
    query(
      collection(db, 'job_applications'),
      where('companyId', '==', companyId),
      orderBy('createdAt', 'desc'),
      limit(200)
    )
  );
  return snap.docs.map((d) => d.data() as JobApplicationDoc);
}

/**
 * Aplicare dintr-o atingere: creează atomic aplicarea (cu id determinist jobId_uid),
 * thread-ul (sau îl actualizează pe cel existent) și mesajul de tip 'application'.
 */
export async function submitJobApplication(params: {
  job: JobListing;
  candidateUid: string;
  cv: CandidateCV;
  message?: string;
}): Promise<{ application: JobApplicationDoc; thread: JobThread }> {
  if (!db) throw new Error('Firestore indisponibil.');
  const { job, candidateUid, cv, message } = params;
  const appId = makeJobAppId(job.id, candidateUid);
  const threadId = appId;
  const nowIso = new Date().toISOString();
  const trimmedMsg = (message || '').trim().slice(0, 1500);

  const cvSnapshot: CandidateCV = JSON.parse(JSON.stringify(cv));

  const application: JobApplicationDoc = {
    id: appId,
    jobId: job.id,
    jobTitle: job.title,
    jobCity: job.city,
    companyId: job.companyId,
    companyName: job.companyName,
    candidateUid,
    cvSnapshot,
    pdfKey: cvSnapshot.pdfKey || null,
    pdfName: cvSnapshot.pdfName || null,
    message: trimmedMsg || '',
    status: 'trimisa',
    threadId,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const thread: JobThread = {
    id: threadId,
    jobId: job.id,
    jobTitle: job.title,
    jobCity: job.city,
    jobStatus: job.status,
    companyId: job.companyId,
    companyName: job.companyName,
    candidateUid,
    candidateName: cvSnapshot.personal.fullName || 'Candidat',
    candidateTitle: cvSnapshot.personal.title || '',
    applicationId: appId,
    hasApplication: true,
    applicationStatus: 'trimisa',
    candidateReplied: true,
    lastMessageText: trimmedMsg
      ? `Aplicare: ${trimmedMsg.slice(0, 120)}`
      : `Aplicare pentru ${job.title}`,
    lastMessageAt: nowIso,
    lastMessageSenderUid: candidateUid,
    unreadEmployer: 1,
    unreadCandidate: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const msgId = `app_${Date.now()}`;
  const appMessage: JobMessage = {
    id: msgId,
    threadId,
    senderUid: candidateUid,
    type: 'application',
    text: trimmedMsg,
    applicationId: appId,
    createdAt: nowIso,
  };

  const batch = writeBatch(db);
  batch.set(
    doc(db, 'job_applications', appId),
    stripUndefined(application as unknown as Record<string, unknown>)
  );
  batch.set(
    doc(db, 'job_threads', threadId),
    stripUndefined(thread as unknown as Record<string, unknown>),
    { merge: true }
  );
  batch.set(
    doc(db, 'job_threads', threadId, 'messages', msgId),
    stripUndefined(appMessage as unknown as Record<string, unknown>)
  );
  await batch.commit();

  // Incrementăm contorul pe job best-effort (non-blocking)
  updateDoc(doc(db, 'jobs', job.id), { applicationsCount: increment(1) }).catch(() => {});

  return { application, thread };
}

export async function updateApplicationStatus(
  appId: string,
  threadId: string,
  status: JobAppStatus
): Promise<void> {
  if (!db) throw new Error('Firestore indisponibil.');
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);
  batch.update(doc(db, 'job_applications', appId), {
    status,
    updatedAt: nowIso,
  });
  batch.update(doc(db, 'job_threads', threadId), {
    applicationStatus: status,
    updatedAt: nowIso,
  });
  await batch.commit();
}

export async function fetchCandidateJobThreads(candidateUid: string): Promise<JobThread[]> {
  if (!db || !candidateUid) return [];
  const snap = await getDocs(
    query(
      collection(db, 'job_threads'),
      where('candidateUid', '==', candidateUid),
      orderBy('lastMessageAt', 'desc'),
      limit(100)
    )
  );
  return snap.docs.map((d) => ({ ...(d.data() as JobThread), id: d.id }));
}

export async function fetchEmployerJobThreads(companyId: string): Promise<JobThread[]> {
  if (!db || !companyId) return [];
  const snap = await getDocs(
    query(
      collection(db, 'job_threads'),
      where('companyId', '==', companyId),
      orderBy('lastMessageAt', 'desc'),
      limit(200)
    )
  );
  return snap.docs.map((d) => ({ ...(d.data() as JobThread), id: d.id }));
}

export async function fetchJobThreadMessages(threadId: string): Promise<JobMessage[]> {
  if (!db || !threadId) return [];
  const snap = await getDocs(
    query(
      collection(db, 'job_threads', threadId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(200)
    )
  );
  return snap.docs.map((d) => ({ ...(d.data() as JobMessage), id: d.id }));
}

export async function sendJobThreadMessage(params: {
  thread: JobThread;
  senderUid: string;
  isEmployer: boolean;
  text: string;
}): Promise<JobMessage> {
  if (!db) throw new Error('Firestore indisponibil.');
  const trimmed = params.text.trim();
  if (!trimmed) throw new Error('Mesajul este gol.');
  const nowIso = new Date().toISOString();
  const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const msg: JobMessage = {
    id: msgId,
    threadId: params.thread.id,
    senderUid: params.senderUid,
    type: 'text',
    text: trimmed,
    createdAt: nowIso,
  };

  const threadUpdate: Record<string, unknown> = {
    lastMessageText: trimmed.slice(0, 140),
    lastMessageAt: nowIso,
    lastMessageSenderUid: params.senderUid,
    updatedAt: nowIso,
  };
  if (params.isEmployer) {
    threadUpdate.unreadCandidate = increment(1);
    threadUpdate.unreadEmployer = 0;
  } else {
    threadUpdate.unreadEmployer = increment(1);
    threadUpdate.unreadCandidate = 0;
    threadUpdate.candidateReplied = true;
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'job_threads', params.thread.id, 'messages', msgId), msg);
  batch.update(doc(db, 'job_threads', params.thread.id), threadUpdate);
  await batch.commit();
  return msg;
}

export async function markJobThreadRead(
  threadId: string,
  isEmployer: boolean
): Promise<void> {
  if (!db || !threadId) return;
  await updateDoc(doc(db, 'job_threads', threadId), {
    [isEmployer ? 'unreadEmployer' : 'unreadCandidate']: 0,
  }).catch(() => {});
}

// ---------- SAVED JOBS & ALERTS ----------

export async function fetchSavedJobs(uid: string): Promise<SavedJobItem[]> {
  if (!db || !uid) return [];
  const snap = await getDocs(
    query(collection(db, 'users', uid, 'saved_jobs'), orderBy('savedAt', 'desc'), limit(100))
  );
  return snap.docs.map((d) => d.data() as SavedJobItem);
}

export async function toggleSavedJob(uid: string, item: SavedJobItem, currentlySaved: boolean): Promise<boolean> {
  if (!db || !uid) return currentlySaved;
  const ref = doc(db, 'users', uid, 'saved_jobs', item.jobId);
  if (currentlySaved) {
    await deleteDoc(ref);
    return false;
  }
  await setDoc(ref, stripUndefined(item as unknown as Record<string, unknown>));
  return true;
}

export async function fetchJobAlerts(uid: string): Promise<JobAlertItem[]> {
  if (!db || !uid) return [];
  const snap = await getDocs(
    query(collection(db, 'users', uid, 'job_alerts'), orderBy('createdAt', 'desc'), limit(50))
  );
  return snap.docs.map((d) => ({ ...(d.data() as JobAlertItem), id: d.id }));
}

export async function createJobAlert(alert: Omit<JobAlertItem, 'id' | 'createdAt'>): Promise<JobAlertItem> {
  if (!db) throw new Error('Firestore indisponibil.');
  const id = `alert_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const full: JobAlertItem = {
    ...alert,
    id,
    createdAt: new Date().toISOString(),
  };
  await setDoc(
    doc(db, 'users', alert.uid, 'job_alerts', id),
    stripUndefined(full as unknown as Record<string, unknown>)
  );
  return full;
}

export async function deleteJobAlert(uid: string, alertId: string): Promise<void> {
  if (!db) throw new Error('Firestore indisponibil.');
  await deleteDoc(doc(db, 'users', uid, 'job_alerts', alertId));
}

export async function toggleJobAlertActive(uid: string, alertId: string, active: boolean): Promise<void> {
  if (!db) throw new Error('Firestore indisponibil.');
  await updateDoc(doc(db, 'users', uid, 'job_alerts', alertId), { active });
}
