import { NextResponse } from 'next/server';
import {
  calculateAdQuote,
  type AdBillingModel,
  type AdSlotId,
  type AdTargetingScope,
} from '@/lib/ads';
import { getAdsGlobalConfig, getValidPromoCode } from '@/lib/ads-server';

export async function POST(req: Request) {
  let body: {
    code?: unknown;
    slot?: unknown;
    billingModel?: unknown;
    targetingScope?: unknown;
    countiesCount?: unknown;
    durationDays?: unknown;
    budgetEur?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ valid: false, error: 'Payload invalid.' }, { status: 400 });
  }

  const rawCode = typeof body.code === 'string' ? body.code : '';
  const { promo, error } = await getValidPromoCode(rawCode);
  if (!promo) {
    return NextResponse.json({ valid: false, error: error || 'Cod invalid.' }, { status: 404 });
  }

  let quote = null;
  if (body.slot) {
    const config = await getAdsGlobalConfig();
    quote = calculateAdQuote({
      slot: body.slot as AdSlotId,
      billingModel: (body.billingModel as AdBillingModel) || 'fixed',
      targetingScope: (body.targetingScope as AdTargetingScope) || 'local_single',
      countiesCount: typeof body.countiesCount === 'number' ? body.countiesCount : 1,
      durationDays: typeof body.durationDays === 'number' ? body.durationDays : 30,
      budgetEur: typeof body.budgetEur === 'number' ? body.budgetEur : undefined,
      promo,
      trafficEstimates: config.trafficEstimates,
    });
  }

  return NextResponse.json({
    valid: true,
    promo: {
      code: promo.code,
      type: promo.type,
      value: promo.value,
      description: promo.description || '',
    },
    quote,
  });
}
