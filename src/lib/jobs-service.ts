import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import type { JobApplication, JobApplicationStatus, JobProfile } from './types';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

export const JOB_APPLICATION_STATUS_META: Record<
  JobApplicationStatus,
  { candidateLabel: string; employerLabel: string; badgeCls: string }
> = {
  new: {
    candidateLabel: 'Trimisă',
    employerLabel: 'Nou',
    badgeCls: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
  },
  seen: {
    candidateLabel: 'Văzută',
    employerLabel: 'Văzut',
    badgeCls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  reviewing: {
    candidateLabel: 'În analiză',
    employerLabel: 'În analiză',
    badgeCls: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300',
  },
  interview: {
    candidateLabel: 'Interviu',
    employerLabel: 'Interviu',
    badgeCls: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300',
  },
  hired: {
    candidateLabel: 'Ofertă / Angajat',
    employerLabel: 'Angajat',
    badgeCls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  rejected: {
    candidateLabel: 'Respinsă',
    employerLabel: 'Respins',
    badgeCls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  },
};

export async function fetchJobProfile(uid: string): Promise<JobProfile | null> {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'jobProfiles', uid));
    return snap.exists() ? (snap.data() as JobProfile) : null;
  } catch {
    return null;
  }
}

export async function saveJobProfile(profile: JobProfile): Promise<void> {
  if (!db) return;
  await setDoc(
    doc(db, 'jobProfiles', profile.uid),
    stripUndefined(profile as unknown as Record<string, unknown>),
    { merge: true }
  );
}

export async function deleteJobProfile(uid: string): Promise<void> {
  if (!db) return;
  await deleteDoc(doc(db, 'jobProfiles', uid));
}

export async function fetchMyJobApplications(uid: string): Promise<JobApplication[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'jobApplications'), where('applicantId', '==', uid), limit(100))
    );
    return snap.docs
      .map((d) => d.data() as JobApplication)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch {
    return [];
  }
}

export async function fetchEmployerJobApplications(
  employerId: string
): Promise<JobApplication[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'jobApplications'), where('employerId', '==', employerId), limit(100))
    );
    return snap.docs
      .map((d) => d.data() as JobApplication)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch {
    return [];
  }
}

export async function createJobApplication(application: JobApplication): Promise<void> {
  if (!db) return;
  await setDoc(
    doc(db, 'jobApplications', application.id),
    stripUndefined(application as unknown as Record<string, unknown>)
  );
}

export async function updateJobApplicationByEmployer(
  appId: string,
  patch: { status?: JobApplicationStatus; employerNotes?: string }
): Promise<void> {
  if (!db) return;
  await updateDoc(
    doc(db, 'jobApplications', appId),
    stripUndefined({
      ...patch,
      updatedAt: new Date().toISOString(),
    })
  );
}
