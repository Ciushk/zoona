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
import { GA_ID, GOOGLE_ADS_ID } from '@/lib/analytics';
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

const GOOGLE_INIT_SCRIPT = "(function(){try{var c=window.Capacitor;if(c&&c.isNativePlatform&&c.isNativePlatform()){var pl=c.getPlatform?c.getPlatform():'';if(!pl||pl==='android')return;}try{var googlePagehide=[];\nEventTarget.prototype.addEventListener=(function(original){\n return function(type,listener,options){\n  try{\n   if(this===window&&type==='pagehide'&&typeof listener==='function'){\n    var stack=(new Error()).stack||'';\n    var lines=stack.split('\\n').slice(1,4).join('\\n');\n    if(lines.indexOf('https://www.googletagmanager.com/')>=0)googlePagehide.push(listener);\n   }\n  }catch(e){}\n  return original.call(this,type,listener,options);\n };\n})(EventTarget.prototype.addEventListener);\nvar pendingPageViews=0;\nfunction pageViewSent(url,body){\n try{\n  if(typeof url!=='string'||url.indexOf('/g/collect')<0)return;\n  if(url.indexOf('en=page_view')>=0||(typeof body==='string'&&body.indexOf('en=page_view')>=0))pendingPageViews=0;\n }catch(e){}\n}\nif(typeof navigator.sendBeacon==='function'){\n var originalBeacon=navigator.sendBeacon;\n navigator.sendBeacon=function(url,data){pageViewSent(url,data);return originalBeacon.apply(this,arguments);};\n}\nif(typeof window.fetch==='function'){\n var originalFetch=window.fetch;\n window.fetch=function(input,init){\n  try{pageViewSent(typeof input==='string'?input:(input&&input.url),init&&init.body);}catch(e){}\n  return originalFetch.apply(this,arguments);\n };\n}\nvar flushTimer=null;\nwindow.__zoonaFlushPageView=function(){\n pendingPageViews=1;\n if(flushTimer)clearInterval(flushTimer);\n var elapsed=0;\n flushTimer=setInterval(function(){\n  elapsed+=150;\n  if(!pendingPageViews||elapsed>10000){clearInterval(flushTimer);flushTimer=null;return;}\n  if(elapsed<300)return;\n  flushGoogle();\n },150);\n};\nfunction flushGoogle(){\n if(!pendingPageViews)return;\n for(var i=0;i<googlePagehide.length;i++){\n  var listener=googlePagehide[i];\n  try{\n   var source=String(listener);\n   // Target Google's lifecycle handler, without notifying Firebase or other page listeners.\n   if(source.indexOf('.persisted')>=0){\n    listener.call(window,new PageTransitionEvent('pagehide',{persisted:true}));\n   }\n  }catch(e){}\n }\n}\ndocument.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')flushGoogle();});\nwindow.addEventListener('pagehide',function(){flushGoogle();});\n\n}catch(e){}\nvar ga=GA_PLACEHOLDER,aw=AW_PLACEHOLDER;if(!ga&&!aw)return;var p=null;try{p=JSON.parse(localStorage.getItem('zoona_cookie_consent_v1')||'null');}catch(e){}var a=!!(p&&p.analytics),m=!!(p&&p.marketing);window.dataLayer=window.dataLayer||[];window.gtag=window.gtag||function(){window.dataLayer.push(arguments);};var consent={ad_storage:m?'granted':'denied',analytics_storage:a?'granted':'denied',ad_user_data:m?'granted':'denied',ad_personalization:m?'granted':'denied'};var initial=Object.assign({},consent);window.gtag('consent','default',initial);window.gtag('js',new Date());if(p)window.gtag('consent','update',consent);var full=window.location.href;window.gtag('set',{page_location:full,page_path:window.location.pathname+window.location.search});if(ga)window.gtag('config',ga,{anonymize_ip:true,send_page_view:true,page_location:full,transport_type:'beacon'});if(aw)window.gtag('config',aw,{page_location:full});window.__zoonaGoogleConfigured=true;if(ga&&window.__zoonaFlushPageView)window.__zoonaFlushPageView();var s=document.createElement('script');s.id='zoona-gtag-script';s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(ga||aw);document.head.appendChild(s);}catch(e){}})();".replace('GA_PLACEHOLDER', JSON.stringify(GA_ID)).replace('AW_PLACEHOLDER', JSON.stringify(GOOGLE_ADS_ID));

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ro" className={`${inter.variable} ${plusJakarta.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: GOOGLE_INIT_SCRIPT }} />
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
