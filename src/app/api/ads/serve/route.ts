import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-auth';
import type { SingleAdSlotId } from '@/lib/ads';
import { getAdsGlobalConfig, getMatchingActiveCampaigns } from '@/lib/ads-server';

export const dynamic = 'force-dynamic';

const VALID_SLOTS = new Set<SingleAdSlotId>([
  'homepage_spotlight',
  'category_top',
  'in_feed',
  'listing_detail',
]);

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const slotParam = (searchParams.get('slot') || '') as SingleAdSlotId;
  const category = searchParams.get('category') || '';
  const county = searchParams.get('county') || '';
  const wantsPreview = searchParams.get('preview') === '1';

  if (!VALID_SLOTS.has(slotParam)) {
    return NextResponse.json({ visible: false, campaigns: [] }, { status: 400 });
  }

  const config = await getAdsGlobalConfig();
  let previewMode = false;

  if (!config.adSlotsVisible) {
    if (!wantsPreview) {
      return NextResponse.json({ visible: false, previewMode: false, campaigns: [] });
    }
    const adminCheck = await verifyAdminRequest(req);
    if (!adminCheck.isAdmin) {
      return NextResponse.json({ visible: false, previewMode: false, campaigns: [] });
    }
    previewMode = true;
  }

  const matched = await getMatchingActiveCampaigns({
    slot: slotParam,
    category,
    county,
  });

  // Return strictly public-safe creative fields (never expose billing/CUI/email)
  const publicCampaigns = matched.map((c) => ({
    id: c.id,
    slot: c.slot,
    displayMode: c.displayMode,
    title: c.title,
    subtitle: c.subtitle || '',
    brandName: c.brandName,
    badgeText: c.badgeText || 'Sponsorizat',
    desktopImageUrl: c.desktopImageUrl || '',
    mobileImageUrl: c.mobileImageUrl || '',
    logoUrl: c.logoUrl || '',
    bgStyle: c.bgStyle || 'light',
    ctaColor: c.ctaColor || '#1668F3',
    ctaType: c.ctaType,
    ctaValue: c.ctaValue,
    ctaButtonText: c.ctaButtonText || '',
  }));

  return NextResponse.json(
    {
      visible: publicCampaigns.length > 0,
      previewMode,
      campaigns: publicCampaigns,
    },
    {
      headers: {
        'Cache-Control': previewMode
          ? 'private, no-store'
          : 'public, s-maxage=15, stale-while-revalidate=30',
      },
    }
  );
}
