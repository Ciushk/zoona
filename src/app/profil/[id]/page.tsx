import { notFound } from 'next/navigation';
import { getAdminDb } from '@/lib/firebase-admin';
import { toPublicSellerProfile } from '@/lib/public-profile';
import { SEED_USERS } from '@/lib/seed-data';
import type { UserProfile } from '@/lib/types';
import { SellerProfileClient } from '@/components/SellerProfileClient';

async function loadPublicSeller(id: string): Promise<UserProfile | null> {
  const seeded = SEED_USERS.find((u) => u.id === id);
  if (seeded) return toPublicSellerProfile(seeded);
  const adminDb = getAdminDb();
  if (!adminDb) return null;
  try {
    const snap = await adminDb.collection('users').doc(id).get();
    return snap.exists ? toPublicSellerProfile(snap.data() as UserProfile) : null;
  } catch {
    return null;
  }
}

export default async function SellerProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const seller = await loadPublicSeller(id);

  if (!seller) {
    notFound();
  }

  return <SellerProfileClient sellerId={id} initialSeller={seller} />;
}
