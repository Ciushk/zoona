import { NextResponse } from 'next/server';
import { getAdsGlobalConfig } from '@/lib/ads-server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const config = await getAdsGlobalConfig();
  return NextResponse.json(
    {
      adSlotsVisible: config.adSlotsVisible,
      publicPageLinked: config.publicPageLinked,
      trafficEstimates: config.trafficEstimates,
    },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=10, stale-while-revalidate=30',
      },
    }
  );
}
