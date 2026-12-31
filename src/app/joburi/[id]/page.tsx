import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getAdminDb } from '@/lib/firebase-admin';
import type { JobListing } from '@/lib/jobs-types';
import { JobDetailClient } from '@/components/jobs/JobDetailClient';

export const dynamic = 'force-dynamic';

async function getJobByIdServer(id: string): Promise<JobListing | null> {
  const db = getAdminDb();
  if (!db || !id) return null;
  try {
    const snap = await db.collection('jobs').doc(id).get();
    if (!snap.exists) return null;
    return { ...(snap.data() as JobListing), id: snap.id };
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const job = await getJobByIdServer(id);
  if (!job) {
    return { title: 'Job inexistent — Zoona Joburi', robots: { index: false, follow: false } };
  }
  const isActive = job.status === 'active';
  return {
    title: `${job.title} — ${job.companyName} | Zoona Joburi`,
    description:
      job.description?.aboutRole?.slice(0, 155) ||
      `Loc de muncă: ${job.title} la ${job.companyName} în ${job.city}.`,
    alternates: { canonical: `/joburi/${job.id}` },
    robots: isActive ? { index: true, follow: true } : { index: false, follow: true },
  };
}

function buildJobPostingJsonLd(job: JobListing) {
  const employmentTypeMap: Record<string, string> = {
    'Full-time': 'FULL_TIME',
    'Part-time': 'PART_TIME',
    'Proiect / Colaborare': 'CONTRACTOR',
    Sezonier: 'TEMPORARY',
    Internship: 'INTERN',
  };

  return {
    '@context': 'https://schema.org/',
    '@type': 'JobPosting',
    title: job.title,
    description: [
      job.description?.aboutRole,
      job.description?.responsibilities,
      job.description?.requirements,
    ]
      .filter(Boolean)
      .join('\n\n'),
    datePosted: job.publishedAt,
    validThrough: job.expiresAt,
    employmentType: employmentTypeMap[job.schedule] || 'FULL_TIME',
    hiringOrganization: {
      '@type': 'Organization',
      name: job.companyName,
    },
    jobLocation: {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        addressLocality: job.city || 'România',
        addressRegion: job.county || '',
        addressCountry: 'RO',
      },
    },
    ...(job.workMode === 'Remote' ? { jobLocationType: 'TELECOMMUTE' } : {}),
    ...(job.salaryMin && job.salaryMin > 0
      ? {
          baseSalary: {
            '@type': 'MonetaryAmount',
            currency: job.currency || 'RON',
            value: {
              '@type': 'QuantitativeValue',
              minValue: job.salaryMin,
              ...(job.salaryMax ? { maxValue: job.salaryMax } : {}),
              unitText: 'MONTH',
            },
          },
        }
      : {}),
  };
}

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const job = await getJobByIdServer(id);
  if (!job) notFound();

  return (
    <>
      {job.status === 'active' && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(buildJobPostingJsonLd(job)) }}
        />
      )}
      <JobDetailClient job={job} />
    </>
  );
}
