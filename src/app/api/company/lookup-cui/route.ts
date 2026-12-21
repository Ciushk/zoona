import { NextResponse } from 'next/server';
import { lookupCuiAtAnaf } from '@/lib/anaf';

export async function POST(req: Request) {
  let body: { cui?: unknown };
  try {
    body = (await req.json()) as { cui?: unknown };
  } catch {
    return NextResponse.json({ error: 'Payload JSON invalid.' }, { status: 400 });
  }

  const rawCui = typeof body.cui === 'string' ? body.cui : String(body.cui || '');
  const result = await lookupCuiAtAnaf(rawCui);

  if (!result.found) {
    return NextResponse.json(result, { status: result.fallbackManual ? 200 : 400 });
  }

  if (result.isInactive || result.isDeregistered) {
    return NextResponse.json(
      {
        ...result,
        rejected: true,
        message:
          'Această firmă apare inactivă sau radiată în registrul ANAF și nu poate crea cont de firmă.',
      },
      { status: 422 }
    );
  }

  return NextResponse.json(result);
}
