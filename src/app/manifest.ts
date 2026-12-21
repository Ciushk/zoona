import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Zoona — Anunțuri locale din România',
    short_name: 'Zoona',
    description:
      'Descoperă anunțuri locale aproape de tine pe Zoona.ro și publică 100% gratuit cu predare personală.',
    start_url: '/',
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
}
