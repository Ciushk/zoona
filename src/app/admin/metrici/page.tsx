import type { Metadata } from 'next';
import AdminMetricsClient from '@/components/AdminMetricsClient';

export const metadata: Metadata = {
  title: 'Admin Metrici landing — Zoona.ro',
  robots: { index: false, follow: false },
};

export default function AdminMetricsPage() {
  return <AdminMetricsClient />;
}
