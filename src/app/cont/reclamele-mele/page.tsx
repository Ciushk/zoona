import type { Metadata } from 'next';
import MyAdsClient from '@/components/MyAdsClient';

export const metadata: Metadata = {
  title: 'Reclamele mele — Zoona Ads',
  description: 'Statistici zilnice, campanii active și gestionare anunțuri sponsorizate pe Zoona.ro.',
  robots: { index: false, follow: false },
};

export default function MyAdsPage() {
  return <MyAdsClient />;
}
