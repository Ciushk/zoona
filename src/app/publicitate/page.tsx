import type { Metadata } from 'next';
import PublicitateClient from '@/components/PublicitateClient';

export const metadata: Metadata = {
  title: 'Publicitate B2B pe Zoona.ro — Promovează-ți afacerea local și național',
  description:
    'Soluții de publicitate B2B pe Zoona.ro: bannere spotlight, carduri native în feed și pachete combo. Prețuri finale fără TVA, PIXEL WEBAPP S.R.L.',
};

export default function PublicitatePage() {
  return <PublicitateClient />;
}
