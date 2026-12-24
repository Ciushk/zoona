import { NextResponse } from 'next/server';
import { getAdsGlobalConfig, verifyOwnerPreviewToken } from '@/lib/ads-server';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const config = await getAdsGlobalConfig();
  const hasAuthHeader = Boolean(req.headers.get('authorization'));
  const isOwnerPreview = hasAuthHeader ? await verifyOwnerPreviewToken(req) : false;

  const effectiveVisible =
    config.adSlotsVisible || (isOwnerPreview && config.adminPreviewOnly !== false);

  return NextResponse.json(
    {
      adSlotsVisible: effectiveVisible,
      publicPageLinked: config.publicPageLinked,
      isAdminPreview: !config.adSlotsVisible && effectiveVisible,
      globalAdSlotsVisible: config.adSlotsVisible,
      trafficEstimates: config.trafficEstimates,
    },
    {
      headers: {
        'Cache-Control':
          hasAuthHeader || (!config.adSlotsVisible && effectiveVisible)
            ? 'private, no-store'
            : 'public, s-maxage=10, stale-while-revalidate=30',
      },
    }
  );
}
