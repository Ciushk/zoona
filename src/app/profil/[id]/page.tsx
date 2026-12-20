import { notFound } from 'next/navigation';
import { fetchUserProfile } from '@/lib/firestore-service';
import { SEED_USERS } from '@/lib/seed-data';
import { SellerProfileClient } from '@/components/SellerProfileClient';

export default async function SellerProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const seller = SEED_USERS.find((u) => u.id === id) || (await fetchUserProfile(id));

  if (!seller) {
    notFound();
  }

  return <SellerProfileClient sellerId={id} />;
}
