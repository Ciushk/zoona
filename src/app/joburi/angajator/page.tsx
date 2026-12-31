import type { Metadata } from 'next';
import { Suspense } from 'react';
import { EmployerDashboardClient } from '@/components/jobs/EmployerDashboardClient';

export const metadata: Metadata = {
  title: 'Panou Angajator — Zoona Joburi',
  description: 'Gestionează joburile publicate, candidații și profilul firmei pe Zoona Joburi.',
  robots: { index: false, follow: false },
};

export default function JoburiAngajatorPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl p-6 text-sm text-[var(--text-muted)]">Se încarcă panoul...</div>}>
      <EmployerDashboardClient />
    </Suspense>
  );
}
