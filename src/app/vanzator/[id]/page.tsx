import { permanentRedirect } from 'next/navigation';

export default async function SellerPublicProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  permanentRedirect(`/profil/${encodeURIComponent(id)}`);
}
