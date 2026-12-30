import type { Metadata, Viewport } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { MarketplaceProvider } from '@/components/MarketplaceProvider';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { MobileBottomNav } from '@/components/MobileBottomNav';
import { AuthModal } from '@/components/AuthModal';
import { OnboardingModal } from '@/components/OnboardingModal';
import { NotificationOnboardingModal } from '@/components/NotificationOnboardingModal';
import { PwaInstallProvider } from '@/components/PwaInstallProvider';
import { PwaRegister } from '@/components/PwaRegister';
import { ResumeBlankRecovery } from '@/components/ResumeBlankRecovery';
import { NativeAppUrlListener } from '@/components/NativeAppUrlListener';
import { AnalyticsScripts } from '@/components/AnalyticsScripts';
import { AdLandingBeacon } from '@/components/AdLandingBeacon';
import { ReturnToTracker } from '@/components/ReturnToTracker';
import { CookieConsentBanner } from '@/components/CookieConsentBanner';
import { GooglePlayInstallPopup } from '@/components/GooglePlayInstallPopup';
import { ScrollToTop } from '@/components/ScrollToTop';
import { SplashScreen } from '@/components/SplashScreen';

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
  manifest: '/api/pwa-manifest',
  title: {
    default: 'Zoona — Anunțuri locale din România, publicare gratuită',
    template: '%s | Zoona.ro',
  },
  description:
    'Descoperă anunțuri locale aproape de tine pe Zoona.ro. Caută rapid fără diacritice, compară prețuri în lei și euro și vinde 100% gratuit cu predare personală.',
  icons: {
    icon: [
      { url: '/favicon.ico' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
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
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Zoona — Anunțuri locale aproape de tine',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Zoona — Marketplace local pentru România',
    description:
      'Publică anunțuri 100% gratuit și găsește produse aproape de tine, fără reclame intruzive.',
    images: ['/og-image.png'],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#2563EB',
};

const THEME_INIT_SCRIPT = `(function(){try{var u=localStorage.getItem('zoona_ui_prefs');var r=u||localStorage.getItem('zoona_state_v2');var p=r?JSON.parse(r):null;var t=p&&p.theme?p.theme:(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');var d=document.documentElement;if(t==='dark'){d.classList.add('dark');d.setAttribute('data-theme','dark');d.style.backgroundColor='#0B1120';}else{d.classList.remove('dark');d.setAttribute('data-theme','light');d.style.backgroundColor='#F7F8FA';}if(p&&p.largeText){d.setAttribute('data-zoom','large');}else{d.removeAttribute('data-zoom');}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ro" className={`${inter.variable} ${plusJakarta.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-[var(--bg)] text-[var(--text)] antialiased">
        <AnalyticsScripts />
        <AdLandingBeacon />
        <PwaRegister />
        <ResumeBlankRecovery />
        <NativeAppUrlListener />
        <PwaInstallProvider>
          <MarketplaceProvider>
            <ReturnToTracker />
            <SplashScreen />
            <ScrollToTop />
            <div className="flex min-h-screen flex-col">
              <Header />
              <main className="pb-safe-nav flex-1 md:pb-24">{children}</main>
              <Footer />
              <MobileBottomNav />
            </div>
            <AuthModal />
            <OnboardingModal />
            <NotificationOnboardingModal />
            <CookieConsentBanner />
            <GooglePlayInstallPopup />
          </MarketplaceProvider>
        </PwaInstallProvider>
      </body>
    </html>
  );
}
