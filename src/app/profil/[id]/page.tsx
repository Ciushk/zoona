import { notFound } from 'next/navigation';
import { SEED_USERS } from '@/lib/seed-data';
import { SellerProfileClient } from '@/components/SellerProfileClient';

export default async function SellerProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const seller = SEED_USERS.find((u) => u.id === id);

  if (!seller) {
    notFound();
  }

  return <SellerProfileClient sellerId={id} />;
}
