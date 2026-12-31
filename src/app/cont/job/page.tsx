import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CandidateJobHubClient } from '@/components/jobs/CandidateJobHubClient';

export const metadata: Metadata = {
  title: 'Contul meu de job — Zoona Joburi',
  description: 'Urmărește aplicările tale, joburile salvate și alertele pe Zoona Joburi.',
  robots: { index: false, follow: false },
};

export default function ContJobPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl p-6 text-sm text-[var(--text-muted)]">Se încarcă...</div>}>
      <CandidateJobHubClient />
    </Suspense>
  );
}
