import { NextResponse } from 'next/server';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const handoff = (searchParams.get('handoff') || '').trim();
  const startUrl = handoff ? `/?pwa_handoff=${encodeURIComponent(handoff)}` : '/';

  const manifest = {
    name: 'Zoona — Anunțuri locale din România',
    short_name: 'Zoona',
    description:
      'Descoperă anunțuri locale aproape de tine pe Zoona.ro și publică 100% gratuit cu predare personală.',
    start_url: startUrl,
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
  };

  return new NextResponse(JSON.stringify(manifest), {
    status: 200,
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
