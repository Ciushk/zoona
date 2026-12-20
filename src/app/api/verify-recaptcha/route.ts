import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const { token } = (await request.json()) as { token?: string };
    const secret = process.env.RECAPTCHA_SECRET_KEY;

    if (!secret) {
      return NextResponse.json({ success: true, mode: 'unconfigured' });
    }

    if (!token) {
      return NextResponse.json(
        { success: false, error: 'Te rugăm să confirmi verificarea reCAPTCHA.' },
        { status: 400 }
      );
    }

    const body = new URLSearchParams({
      secret,
      response: token,
    });

    const verifyRes = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const data = (await verifyRes.json()) as { success?: boolean };

    if (!data.success) {
      return NextResponse.json(
        { success: false, error: 'Verificarea reCAPTCHA a eșuat. Încearcă din nou.' },
        { status: 400 }
      );
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { success: false, error: 'Eroare la verificarea reCAPTCHA.' },
      { status: 500 }
    );
  }
}
