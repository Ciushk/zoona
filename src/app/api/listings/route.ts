import { NextResponse } from 'next/server';
import { getServerInitialListings } from '@/lib/server-listings';

export async function GET() {
  const items = await getServerInitialListings();
  return NextResponse.json(
    { ok: true, items },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30',
      },
    }
  );
}
