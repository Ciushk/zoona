import { NextResponse } from 'next/server';
import { getPromotionPackage } from '@/lib/pricing';

/**
 * Endpoint pregătit pentru Stripe Checkout (doar pachete opționale de promovare).
 * Dacă STRIPE_SECRET_KEY lipsește din .env, returnează automat un răspuns DEMO funcțional.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { listingId, tier } = body as { listingId?: string; tier?: string };

    if (!listingId || !tier) {
      return NextResponse.json(
        { error: 'Parametri lipsă: listingId și tier sunt obligatorii.' },
        { status: 400 }
      );
    }

    const pkg = getPromotionPackage(tier);
    if (!pkg) {
      return NextResponse.json(
        { error: 'Pachetul de promovare selectat nu este valid.' },
        { status: 400 }
      );
    }

    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeKey) {
      return NextResponse.json({
        mode: 'demo',
        status: 'demo_paid',
        sessionId: `demo_cs_${Date.now()}`,
        package: pkg,
        message: 'Cheile Stripe nu sunt configurate. Promovarea a fost activată în mod DEMO.',
      });
    }

    // Structură pregătită pentru integrare reală Stripe Checkout Session
    return NextResponse.json({
      mode: 'stripe_ready',
      status: 'pending',
      package: pkg,
      message: 'Configurează SDK-ul Stripe și price IDs pentru redirecționare reală.',
    });
  } catch {
    return NextResponse.json({ error: 'Cerere invalidă.' }, { status: 400 });
  }
}
