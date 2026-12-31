import type { Metadata } from 'next';
import { Suspense } from 'react';
import { EmployerPublishJobClient } from '@/components/jobs/EmployerPublishJobClient';

export const metadata: Metadata = {
  title: 'Publică un job gratuit — Zoona Joburi',
  description: 'Publică locuri de muncă gratuit pe Zoona Joburi în 4 pași simpli, pentru firme verificate CUI.',
  robots: { index: false, follow: false },
};

export default function JoburiPublicaPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-3xl p-6 text-sm text-[var(--text-muted)]">Se încarcă...</div>}>
      <EmployerPublishJobClient />
    </Suspense>
  );
}
