import React from 'react';
import type { Metadata } from 'next';
import { getAdminDb } from '@/lib/firebase-admin';
import type { Listing } from '@/lib/types';
import { EditListingClient } from '@/components/EditListingClient';

export const metadata: Metadata = {
  title: 'Editează anunțul',
  robots: { index: false, follow: false },
};

async function loadFullListing(id: string): Promise<Listing | null> {
  const adminDb = getAdminDb();
  if (!adminDb) return null;
  try {
    const snap = await adminDb.collection('listings').doc(id).get();
    if (!snap.exists) return null;
    return {
      ...(snap.data() as Listing),
      id: snap.id,
    };
  } catch {
    return null;
  }
}

export default async function EditListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const initialListing = await loadFullListing(id);
  return <EditListingClient listingId={id} initialListing={initialListing} />;
}
