import type { NextConfig } from "next";

const BUILD_ID =
  process.env.NEXT_PUBLIC_BUILD_ID || process.env.K_REVISION || String(Date.now());

const nextConfig: NextConfig = {
  poweredByHeader: false,
  env: {
    NEXT_PUBLIC_BUILD_ID: BUILD_ID,
  },
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          },
          {
            key: 'Service-Worker-Allowed',
            value: '/',
          },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin-allow-popups',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(self)',
          },
        ],
      },
    ];
  },
  async rewrites() {
    const authProject = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'zoona-bf1c2';
    return [
      {
        source: '/__/auth/:path*',
        destination: `https://${authProject}.firebaseapp.com/__/auth/:path*`,
      },
      {
        source: '/__/firebase/:path*',
        destination: `https://${authProject}.firebaseapp.com/__/firebase/:path*`,
      },
    ];
  },
  async redirects() {
    const moved: Array<{
      oldCat: string;
      oldSub: string;
      newCat: string;
      newSub: string;
    }> = [
      { oldCat: 'casa-gradina', oldSub: 'electrocasnice', newCat: 'electronice-telefoane', newSub: 'electrocasnice' },
      { oldCat: 'imobiliare', oldSub: 'cazare-regim-hotelier', newCat: 'cazare-turism', newSub: 'cazare-regim-hotelier' },
      { oldCat: 'imobiliare', oldSub: 'cazare', newCat: 'cazare-turism', newSub: 'cazare-regim-hotelier' },
      { oldCat: 'imobiliare', oldSub: 'regim-hotelier', newCat: 'cazare-turism', newSub: 'cazare-regim-hotelier' },
      { oldCat: 'auto-moto', oldSub: 'trotinete-scutere', newCat: 'sport-timp-liber', newSub: 'trotinete-role-skateboard' },
      { oldCat: 'moda-frumusete', oldSub: 'haine-incaltaminte-copii', newCat: 'mama-copil', newSub: 'hainute' },
      { oldCat: 'sport-timp-liber', oldSub: 'carti-muzica-arta', newCat: 'carti-muzica-arta', newSub: 'arta-antichitati' },
      { oldCat: 'sport-timp-liber', oldSub: 'bilete-vouchere', newCat: 'carti-muzica-arta', newSub: 'bilete-vouchere' },
      { oldCat: 'electronice-telefoane', oldSub: 'audio-hifi', newCat: 'electronice-telefoane', newSub: 'tv-audio-foto' },
      { oldCat: 'agro-industrie', oldSub: 'scule', newCat: 'casa-gradina', newSub: 'scule' },
    ];

    const rules: Array<Record<string, unknown>> = [
      {
        source: '/anunturi/locuri-de-munca',
        destination: '/joburi',
        statusCode: 301,
      },
      {
        source: '/anunturi/locuri-de-munca/:path*',
        destination: '/joburi',
        statusCode: 301,
      },
      {
        source: '/anunturi/servicii-meseriasi',
        destination: '/anunturi/servicii',
        permanent: true,
      },
      {
        source: '/anunturi/servicii-meseriasi/:oras',
        destination: '/anunturi/servicii/:oras',
        permanent: true,
      },
    ];

    for (const m of moved) {
      for (const paramKey of ['subcategorie', 'sub'] as const) {
        rules.push({
          source: `/anunturi/${m.oldCat}`,
          has: [{ type: 'query' as const, key: paramKey, value: m.oldSub }],
          destination: `/anunturi/${m.newCat}?${paramKey}=${m.newSub}`,
          permanent: true,
        } as (typeof rules)[number]);
        rules.push({
          source: `/anunturi/${m.oldCat}/:oras`,
          has: [{ type: 'query' as const, key: paramKey, value: m.oldSub }],
          destination: `/anunturi/${m.newCat}/:oras?${paramKey}=${m.newSub}`,
          permanent: true,
        } as (typeof rules)[number]);
      }
    }

    return rules as unknown as Awaited<ReturnType<NonNullable<NextConfig['redirects']>>>;
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: 'https', hostname: '**.r2.dev' },
      { protocol: 'https', hostname: 'img.zoona.ro' },
      { protocol: 'https', hostname: 'cdn.zoona.ro' },
      { protocol: 'https', hostname: 'firebasestorage.googleapis.com' },
      { protocol: 'https', hostname: 'i.ytimg.com' },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
