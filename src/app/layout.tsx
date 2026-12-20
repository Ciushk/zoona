import type { Metadata, Viewport } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { MarketplaceProvider } from '@/components/MarketplaceProvider';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { MobileBottomNav } from '@/components/MobileBottomNav';
import { AuthModal } from '@/components/AuthModal';
import { PwaRegister } from '@/components/PwaRegister';

const inter = Inter({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-inter',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-plus-jakarta',
  weight: ['500', '600', '700', '800'],
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://zoona.ro'),
  manifest: '/manifest.webmanifest',
  title: {
    default: 'Zoona — Anunțuri locale din România, publicare gratuită',
    template: '%s | Zoona.ro',
  },
  description:
    'Descoperă anunțuri locale din zona ta pe Zoona.ro. Caută rapid fără diacritice, compară prețuri în lei și euro și vinde 100% gratuit cu predare personală.',
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Zoona',
  },
  openGraph: {
    type: 'website',
    locale: 'ro_RO',
    url: 'https://zoona.ro',
    siteName: 'Zoona',
    title: 'Zoona — Marketplace local pentru România',
    description:
      'Publică anunțuri 100% gratuit și găsește produse aproape de tine, fără reclame intruzive.',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#2563EB',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ro" className={`${inter.variable} ${plusJakarta.variable}`}>
      <body className="min-h-screen bg-[var(--bg)] text-[var(--text)] antialiased">
        <PwaRegister />
        <MarketplaceProvider>
          <div className="flex min-h-screen flex-col">
            <Header />
            <main className="pb-safe-nav flex-1 md:pb-0">{children}</main>
            <Footer />
            <MobileBottomNav />
          </div>
          <AuthModal />
        </MarketplaceProvider>
      </body>
    </html>
  );
}
