import type { Metadata } from 'next';
import AdminAdsClient from '@/components/AdminAdsClient';

export const metadata: Metadata = {
  title: 'Admin Reclame B2B — Zoona.ro',
  robots: { index: false, follow: false },
};

export default function AdminAdsPage() {
  return <AdminAdsClient />;
}
