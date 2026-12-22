import { NextResponse } from 'next/server';

const HANDOFF_COOKIE_NAME = 'zoona_pwa_handoff';

function getHandoffFromCookie(req: Request): string {
  const cookieHeader = req.headers.get('cookie') || '';
  for (const part of cookieHeader.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === HANDOFF_COOKIE_NAME) {
      return decodeURIComponent(rest.join('=') || '').trim();
    }
  }
  return '';
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const queryHandoff = (searchParams.get('handoff') || '').trim();
  const rawHandoff = queryHandoff || getHandoffFromCookie(req);
  const handoff = /^[a-f0-9]{16,128}$/i.test(rawHandoff) ? rawHandoff : '';
  const userAgent = req.headers.get('user-agent') || '';
  const isIos = /iPhone|iPad|iPod/i.test(userAgent);

  const manifest: Record<string, unknown> = {
    name: 'Zoona — Anunțuri locale din România',
    short_name: 'Zoona',
    description:
      'Descoperă anunțuri locale aproape de tine pe Zoona.ro și publică 100% gratuit cu predare personală.',
    ...(handoff
      ? { start_url: `/?pwa_handoff=${encodeURIComponent(handoff)}` }
      : !isIos
      ? { start_url: '/' }
      : {}),
    scope: '/',
    launch_handler: {
      client_mode: ['navigate-existing', 'auto'],
    },
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#FFFFFF',
    theme_color: '#2563EB',
    lang: 'ro',
    categories: ['shopping', 'business', 'lifestyle'],
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512-maskable.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Publică gratuit',
        short_name: 'Publică',
        description: 'Publică un anunț gratuit în sub 60 de secunde',
        url: '/publica',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Explorează anunțuri',
        short_name: 'Anunțuri',
        description: 'Caută anunțuri aproape de tine',
        url: '/anunturi',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  };

  return new NextResponse(JSON.stringify(manifest), {
    status: 200,
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'no-store',
      Vary: 'Cookie, User-Agent',
    },
  });
}
