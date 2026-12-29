import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getAdminDb } from '@/lib/firebase-admin';
import { toPublicSellerProfile } from '@/lib/public-profile';
import { SEED_USERS } from '@/lib/seed-data';
import type { UserProfile } from '@/lib/types';
import { isBusinessUser } from '@/lib/business-account';
import { SellerPublicProfileClient } from '@/components/SellerPublicProfileClient';

async function loadSeller(id: string): Promise<UserProfile | null> {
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

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const seller = await loadSeller(id);
  if (!seller) {
    return { title: 'Profil negăsit' };
  }
  const name =
    isBusinessUser(seller) && seller.businessProfile?.companyName
      ? seller.businessProfile.companyName
      : seller.name || 'Profil vânzător';
  return {
    title: `${name} | Zoona`,
    description: `Vezi anunțurile active și evaluările pentru ${name} pe Zoona.`,
  };
}

export default async function SellerPublicProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const seller = await loadSeller(id);
  if (!seller) {
    notFound();
  }
  return <SellerPublicProfileClient sellerId={id} initialSeller={seller} />;
}
