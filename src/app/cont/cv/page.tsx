import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CandidateCvClient } from '@/components/jobs/CandidateCvClient';

export const metadata: Metadata = {
  title: 'CV-ul meu — Zoona Joburi',
  description: 'Completează-ți CV-ul o singură dată și aplică rapid la joburi pe Zoona.',
  robots: { index: false, follow: false },
};

export default function ContCvPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl p-6 text-sm text-[var(--text-muted)]">Se încarcă CV-ul...</div>}>
      <CandidateCvClient />
    </Suspense>
  );
}
