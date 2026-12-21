import React from 'react';
import type { Metadata } from 'next';
import { EditListingClient } from '@/components/EditListingClient';

export const metadata: Metadata = {
  title: 'Editează anunțul',
  robots: { index: false, follow: false },
};

export default async function EditListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EditListingClient listingId={id} />;
}
