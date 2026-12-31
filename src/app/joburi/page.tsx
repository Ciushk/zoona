import type { Metadata } from 'next';
import { getAdminDb } from '@/lib/firebase-admin';
import type { JobListing } from '@/lib/jobs-types';
import { JobsListClient } from '@/components/jobs/JobsListClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Zoona Joburi — Locuri de muncă de la firme verificate CUI',
  description:
    'Caută locuri de muncă în România pe Zoona Joburi. Aplici dintr-o atingere cu CV-ul din profil, fără intermediari, direct la firme verificate CUI.',
  alternates: { canonical: '/joburi' },
};

async function getInitialActiveJobs(): Promise<JobListing[]> {
  const db = getAdminDb();
  if (!db) return [];
  try {
    const snap = await db
      .collection('jobs')
      .where('status', '==', 'active')
      .orderBy('publishedAt', 'desc')
      .limit(40)
      .get();
    return snap.docs.map((d) => ({ ...(d.data() as JobListing), id: d.id }));
  } catch {
    return [];
  }
}

export default async function JoburiPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [initialJobs, sp] = await Promise.all([getInitialActiveJobs(), searchParams]);
  const initialQuery = typeof sp.q === 'string' ? sp.q : '';
  const initialCity =
    typeof sp.loc === 'string'
      ? sp.loc
      : typeof sp.oras === 'string'
      ? sp.oras
      : '';
  const rawRadius = sp.raza ?? sp.radiusKm;
  const parsedRadius = typeof rawRadius === 'string' && rawRadius.trim() !== '' ? Number(rawRadius) : 25;
  const initialRadius = Number.isFinite(parsedRadius) ? parsedRadius : 25;
  const initialDomain = typeof sp.domain === 'string' ? sp.domain : '';

  return (
    <JobsListClient
      initialJobs={initialJobs}
      initialQuery={initialQuery}
      initialCity={initialCity}
      initialRadius={initialRadius}
      initialDomain={initialDomain}
    />
  );
}
