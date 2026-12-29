'use client';

import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  FileText,
  Info,
  Loader2,
  Maximize2,
  Monitor,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  Video,
  Play,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  AD_BANNER_DIMENSIONS_GUIDE,
  AD_CTA_COLOR_PRESETS,
  AD_CTA_OPTIONS,
  AD_NATIVE_BG_STYLES,
  AD_SLOTS_META,
  DEFAULT_TRAFFIC_ESTIMATES,
  MAX_AD_VIDEO_BYTES,
  MIN_BUDGET_EUR,
  calculateAdQuote,
  extractYoutubeVideoId,
  type AdBillingModel,
  type AdCtaType,
  type AdDisplayMode,
  type AdNativeBgStyle,
  type AdPaymentMethod,
  type AdPromoCode,
  type AdSlotId,
  type AdTargetingScope,
  type AdTrafficEstimateRange,
  type AdVideoSource,
  type SingleAdSlotId,
} from '@/lib/ads';
import { CATEGORIES } from '@/lib/categories';
import { auth } from '@/lib/firebase';
import { COUNTIES_AND_CITIES } from '@/lib/locations';
import { AdCreativeRenderer, type ServedAdCampaign } from './AdSlot';
import { useMarketplace } from './MarketplaceProvider';

const SLOT_ORDER: AdSlotId[] = [
  'homepage_spotlight',
  'category_top',
  'in_feed',
  'listing_detail',
  'combo',
];

const ALL_COUNTIES = COUNTIES_AND_CITIES.map((c) => c.county);
const DURATION_CHOICES = [7, 14, 30, 60];

const DEMO_SLOT_IMAGES: Record<SingleAdSlotId, { desktop: string; mobile: string }> = {
  homepage_spotlight: {
    desktop: '/ads-demo/homepage-spotlight-desktop.svg',
    mobile: '/ads-demo/homepage-spotlight-mobile.svg',
  },
  category_top: {
    desktop: '/ads-demo/category-top-desktop.svg',
    mobile: '/ads-demo/category-top-mobile.svg',
  },
  in_feed: {
    desktop: '/ads-demo/in-feed-desktop.svg',
    mobile: '/ads-demo/in-feed-mobile.svg',
  },
  listing_detail: {
    desktop: '/ads-demo/listing-detail.svg',
    mobile: '/ads-demo/listing-detail.svg',
  },
};


export default function PublicitateClient() {
  const router = useRouter();
  const { currentUser, openAuthModal, showToast } = useMarketplace();

  const [trafficEstimates, setTrafficEstimates] = useState<
    Record<AdSlotId, AdTrafficEstimateRange>
  >(DEFAULT_TRAFFIC_ESTIMATES);

  // Gallery state
  const [gallerySlot, setGallerySlot] = useState<AdSlotId>('homepage_spotlight');
  const [galleryDevice, setGalleryDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [galleryMode, setGalleryMode] = useState<AdDisplayMode>('native');

  // Wizard state (Steps 1..4)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [slot, setSlot] = useState<AdSlotId>('in_feed');
  const [billingModel, setBillingModel] = useState<AdBillingModel>('fixed');
  const [targetingScope, setTargetingScope] = useState<AdTargetingScope>('local_single');
  const [selectedCounties, setSelectedCounties] = useState<string[]>(['București']);
  const [selectedCategories, setSelectedCategories] = useState<string[]>(['all']);
  const [durationDays, setDurationDays] = useState<number>(30);
  const [budgetEur, setBudgetEur] = useState<number>(50);

  // Promo
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<AdPromoCode | null>(null);
  const [promoLoading, setPromoLoading] = useState(false);
  const [promoError, setPromoError] = useState('');

  // Step 2: Creative
  const [displayMode, setDisplayMode] = useState<AdDisplayMode>('native');
  const [brandName, setBrandName] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [bgStyle, setBgStyle] = useState<AdNativeBgStyle>('light');
  const [ctaColor, setCtaColor] = useState('#1668F3');
  const [logoUrl, setLogoUrl] = useState('');
  const [ctaType, setCtaType] = useState<AdCtaType>('site');
  const [ctaValue, setCtaValue] = useState('');
  const [ctaButtonText, setCtaButtonText] = useState('');
  const [desktopImageUrl, setDesktopImageUrl] = useState('');
  const [mobileImageUrl, setMobileImageUrl] = useState('');
  const [videoSource, setVideoSource] = useState<AdVideoSource>('upload');
  const [videoUrl, setVideoUrl] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [videoPosterUrl, setVideoPosterUrl] = useState('');
  const [uploadingField, setUploadingField] = useState<'desktop' | 'mobile' | 'logo' | 'video' | 'poster' | null>(null);
  const [singleImageAck, setSingleImageAck] = useState(false);
  const [step2Error, setStep2Error] = useState('');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');

  const isUnifiedSingleBannerSlot = slot === 'listing_detail';
  const hasSingleBannerImage =
    !isUnifiedSingleBannerSlot &&
    displayMode === 'banner' &&
    Boolean(desktopImageUrl) !== Boolean(mobileImageUrl);

  useEffect(() => {
    if (!hasSingleBannerImage) {
      setSingleImageAck(false);
    }
    setStep2Error('');
  }, [hasSingleBannerImage, displayMode, desktopImageUrl, mobileImageUrl]);

  // Step 3: Billing
  const [cui, setCui] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [regCom, setRegCom] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [county, setCounty] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [anafLoading, setAnafLoading] = useState(false);
  const [anafMessage, setAnafMessage] = useState('');

  // Step 4: Payment
  const [paymentMethod, setPaymentMethod] = useState<AdPaymentMethod>('stripe');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    fetch('/api/ads/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.trafficEstimates) {
          setTrafficEstimates(data.trafficEstimates);
        }
      })
      .catch(() => {});
  }, []);

  // Pre-fill billing from currentUser if available
  useEffect(() => {
    if (!currentUser) return;
    setContactName((prev) => prev || currentUser.name || '');
    setContactEmail((prev) => prev || currentUser.email || '');
    setContactPhone((prev) => prev || currentUser.phone || '');
    if (currentUser.businessProfile) {
      setCui((prev) => prev || currentUser.businessProfile?.cui || '');
      setCompanyName((prev) => prev || currentUser.businessProfile?.companyName || '');
      setBrandName((prev) => prev || currentUser.businessProfile?.companyName || '');
    }
  }, [currentUser]);

  const slotMeta = AD_SLOTS_META[slot];
  const effectiveBillingModel: AdBillingModel = slotMeta.supportsCpmCpc ? billingModel : 'fixed';

  const quote = useMemo(
    () =>
      calculateAdQuote({
        slot,
        billingModel: effectiveBillingModel,
        targetingScope,
        countiesCount:
          targetingScope === 'local_multi' ? Math.max(2, selectedCounties.length) : 1,
        durationDays,
        budgetEur,
        promo: appliedPromo,
        trafficEstimates,
      }),
    [
      slot,
      effectiveBillingModel,
      targetingScope,
      selectedCounties.length,
      durationDays,
      budgetEur,
      appliedPromo,
      trafficEstimates,
    ]
  );

  const gallerySampleCampaign: ServedAdCampaign = useMemo(() => {
    const resolvedSlot: SingleAdSlotId = gallerySlot === 'combo' ? 'in_feed' : gallerySlot;
    const demoImgs = DEMO_SLOT_IMAGES[resolvedSlot];
    return {
      id: 'gallery-demo',
      slot: resolvedSlot,
      displayMode: galleryMode,
      brandName: 'AutoHaus România',
      title: 'Finanțare 0% avans pentru mașini rulate verificate',
      subtitle: 'Garanție 24 luni · Livrare oriunde în țară · Istoric complet',
      badgeText: 'Sponsorizat',
      bgStyle: 'accent',
      ctaColor: '#1668F3',
      logoUrl: '/ads-demo/autohaus-logo.svg',
      ctaType: 'whatsapp',
      ctaValue: '0722123456',
      ctaButtonText: 'Cere ofertă pe WhatsApp',
      desktopImageUrl: demoImgs.desktop,
      mobileImageUrl: demoImgs.mobile,
      videoSource: 'upload',
      videoPosterUrl: demoImgs.desktop,
    };
  }, [gallerySlot, galleryMode]);

  const livePreviewCampaign: ServedAdCampaign = useMemo(
    () => ({
      id: 'wizard-preview',
      slot: slot === 'combo' ? 'in_feed' : slot,
      displayMode,
      brandName: brandName.trim() || 'Brandul Tău',
      title: title.trim() || 'Titlul campaniei tale apare aici',
      subtitle:
        subtitle.trim() || 'Descriere scurtă, clară și atractivă pentru clienții Zoona.ro.',
      badgeText: 'Sponsorizat',
      bgStyle,
      ctaColor,
      logoUrl: logoUrl || undefined,
      ctaType,
      ctaValue: ctaValue.trim() || 'https://zoona.ro',
      ctaButtonText: ctaButtonText.trim() || undefined,
      desktopImageUrl: desktopImageUrl || undefined,
      mobileImageUrl: mobileImageUrl || undefined,
      videoSource,
      videoUrl: videoUrl || undefined,
      youtubeVideoId: extractYoutubeVideoId(youtubeUrl) || undefined,
      videoPosterUrl: videoPosterUrl || undefined,
    }),
    [
      slot,
      displayMode,
      brandName,
      title,
      subtitle,
      bgStyle,
      ctaColor,
      logoUrl,
      ctaType,
      ctaValue,
      ctaButtonText,
      desktopImageUrl,
      mobileImageUrl,
      videoSource,
      videoUrl,
      youtubeUrl,
      videoPosterUrl,
    ]
  );

  function toggleCounty(name: string) {
    if (targetingScope === 'local_single') {
      setSelectedCounties([name]);
      return;
    }
    setSelectedCounties((prev) => {
      if (prev.includes(name)) {
        return prev.length > 1 ? prev.filter((c) => c !== name) : prev;
      }
      if (prev.length >= 5) {
        showToast('Poți selecta maxim 5 județe pentru pachetul multi-județ.');
        return prev;
      }
      return [...prev, name];
    });
  }

  function toggleCategory(slug: string) {
    if (slug === 'all') {
      setSelectedCategories(['all']);
      return;
    }
    setSelectedCategories((prev) => {
      const withoutAll = prev.filter((c) => c !== 'all');
      if (withoutAll.includes(slug)) {
        const next = withoutAll.filter((c) => c !== slug);
        return next.length === 0 ? ['all'] : next;
      }
      return [...withoutAll, slug];
    });
  }

  async function handleApplyPromo() {
    setPromoError('');
    if (!promoInput.trim()) return;
    setPromoLoading(true);
    try {
      const res = await fetch('/api/ads/promo/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: promoInput.trim() }),
      });
      const data = (await res.json()) as {
        valid?: boolean;
        error?: string;
        promo?: AdPromoCode;
      };
      if (!res.ok || !data.valid || !data.promo) {
        setAppliedPromo(null);
        setPromoError(data.error || 'Cod invalid.');
      } else {
        setAppliedPromo({ ...data.promo, active: true });
        showToast(`Codul ${data.promo.code} a fost aplicat!`);
      }
    } catch {
      setPromoError('Eroare la verificarea codului.');
    } finally {
      setPromoLoading(false);
    }
  }

  async function handleImageUpload(
    field: 'desktop' | 'mobile' | 'logo' | 'poster',
    file: File | undefined
  ) {
    if (!file) return;
    if (!currentUser || !auth?.currentUser) {
      openAuthModal();
      return;
    }
    if (file.size > 300 * 1024) {
      showToast('Imaginea trebuie să aibă maxim 300 KB.');
      return;
    }

    setUploadingField(field);
    try {
      const token = await auth.currentUser.getIdToken();
      const form = new FormData();
      form.append('file', file);
      if (field === 'logo') {
        form.append('variant', 'logo');
      } else if (field === 'poster') {
        form.append('variant', 'poster');
      }
      const res = await fetch('/api/ads/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const data = (await res.json()) as { ok?: boolean; url?: string; error?: string };
      if (!res.ok || !data.url) {
        showToast(data.error || 'Eroare la încărcare.');
        return;
      }
      if (field === 'desktop') {
        setDesktopImageUrl(data.url);
      } else if (field === 'mobile') {
        setMobileImageUrl(data.url);
      } else if (field === 'poster') {
        setVideoPosterUrl(data.url);
      } else {
        setLogoUrl(data.url);
      }
      showToast(field === 'logo' ? 'Logo încărcat cu succes.' : field === 'poster' ? 'Imagine de copertă încărcată.' : 'Imagine încărcată cu succes.');
    } catch {
      showToast('Nu am putut încărca imaginea.');
    } finally {
      setUploadingField(null);
    }
  }


  async function handleVideoUpload(file?: File | null) {
    if (!file) return;
    if (!currentUser || !auth?.currentUser) {
      openAuthModal();
      return;
    }
    const mime = file.type.toLowerCase();
    if (mime !== 'video/mp4' && mime !== 'video/webm') {
      showToast('Format video acceptat: MP4 sau WebM.');
      return;
    }
    if (file.size > MAX_AD_VIDEO_BYTES) {
      showToast('Videoclipul depășește limita de 8 MB (recomandat 6–15 secunde).');
      return;
    }

    setUploadingField('video');
    try {
      const token = await auth.currentUser.getIdToken();
      const form = new FormData();
      form.append('file', file);
      form.append('variant', 'video');
      const res = await fetch('/api/ads/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const data = (await res.json()) as { ok?: boolean; url?: string; error?: string };
      if (!res.ok || !data.url) {
        showToast(data.error || 'Eroare la încărcarea videoclipului.');
        return;
      }
      setVideoUrl(data.url);
      setStep2Error('');
      showToast('Videoclip încărcat cu succes.');
    } catch {
      showToast('Nu am putut încărca videoclipul.');
    } finally {
      setUploadingField(null);
    }
  }

  async function handleLookupCui() {
    if (!cui.trim()) return;
    setAnafLoading(true);
    setAnafMessage('');
    try {
      const res = await fetch('/api/company/lookup-cui', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cui: cui.trim() }),
      });
      const data = (await res.json()) as {
        found?: boolean;
        companyName?: string;
        regCom?: string;
        address?: string;
        city?: string;
        county?: string;
        message?: string;
      };
      if (data.found) {
        if (data.companyName) setCompanyName(data.companyName);
        if (data.regCom) setRegCom(data.regCom);
        if (data.address) setAddress(data.address);
        if (data.city) setCity(data.city);
        if (data.county) setCounty(data.county);
        setAnafMessage('Datele firmei au fost completate automat din ANAF.');
      } else {
        setAnafMessage(data.message || 'Nu am găsit firma în ANAF. Completează manual.');
      }
    } catch {
      setAnafMessage('Serviciul ANAF este indisponibil. Completează manual.');
    } finally {
      setAnafLoading(false);
    }
  }

  function handleStep2Next() {
    setStep2Error('');
    if (displayMode === 'banner' && !desktopImageUrl && !mobileImageUrl) {
      setStep2Error('Încarcă cel puțin o imagine pentru modul Banner (Mod A).');
      return;
    }
    if (displayMode === 'video') {
      if (videoSource === 'youtube') {
        if (!extractYoutubeVideoId(youtubeUrl)) {
          setStep2Error('Introdu un link YouTube valid (youtube.com/watch?v=..., youtu.be/... sau youtube.com/shorts/...).');
          return;
        }
      } else if (!videoUrl) {
        setStep2Error('Încarcă un videoclip MP4 sau WebM (max 8 MB) pentru modul Video (Mod C).');
        return;
      }
    }
    if (hasSingleBannerImage && !singleImageAck) {
      setStep2Error(
        'Încarcă și a doua variantă sau bifează acordul de mai sus pentru a merge mai departe.'
      );
      return;
    }
    setWizardStep(3);
  }

  async function handleSubmitCampaign() {
    setSubmitError('');
    if (!currentUser || !auth?.currentUser) {
      openAuthModal();
      return;
    }
    if (!title.trim() || !brandName.trim() || !ctaValue.trim()) {
      setSubmitError('Completează titlul, brandul și destinația CTA la pasul 2.');
      return;
    }
    if (displayMode === 'banner' && !desktopImageUrl && !mobileImageUrl) {
      setSubmitError('Încarcă cel puțin o imagine pentru modul Banner la pasul 2.');
      return;
    }
    if (displayMode === 'video') {
      if (videoSource === 'youtube' && !extractYoutubeVideoId(youtubeUrl)) {
        setSubmitError('Link YouTube invalid la pasul 2.');
        return;
      }
      if (videoSource === 'upload' && !videoUrl) {
        setSubmitError('Încarcă un videoclip MP4 sau WebM (max 8 MB) la pasul 2.');
        return;
      }
    }
    if (hasSingleBannerImage && !singleImageAck) {
      setSubmitError(
        'Încarcă și a doua variantă sau bifează acordul de la pasul 2 pentru a merge mai departe.'
      );
      return;
    }
    if (!companyName.trim() || !cui.trim() || !contactEmail.trim()) {
      setSubmitError('Completează denumirea firmei, CUI-ul și email-ul la pasul 3.');
      return;
    }

    setSubmitting(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/ads/campaigns', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          slot,
          billingModel: effectiveBillingModel,
          targetingScope,
          counties: targetingScope === 'national' ? ['all'] : selectedCounties,
          categories: selectedCategories,
          durationDays,
          budgetEur: effectiveBillingModel !== 'fixed' ? budgetEur : undefined,
          displayMode,
          title: title.trim(),
          subtitle: subtitle.trim(),
          brandName: brandName.trim(),
          desktopImageUrl,
          mobileImageUrl,
          logoUrl,
          ...(displayMode === 'video'
            ? {
                videoSource,
                videoUrl: videoSource === 'upload' ? videoUrl : '',
                youtubeUrl: videoSource === 'youtube' ? youtubeUrl.trim() : '',
                youtubeVideoId: videoSource === 'youtube' ? extractYoutubeVideoId(youtubeUrl) || '' : '',
                videoPosterUrl,
              }
            : {}),
          bgStyle,
          ctaColor,
          ctaType,
          ctaValue: ctaValue.trim(),
          ctaButtonText: ctaButtonText.trim(),
          promoCode: appliedPromo?.code || '',
          paymentMethod,
          billing: {
            companyName: companyName.trim(),
            cui: cui.trim(),
            regCom: regCom.trim(),
            address: address.trim(),
            city: city.trim(),
            county: county.trim(),
            contactName: contactName.trim(),
            contactEmail: contactEmail.trim(),
            contactPhone: contactPhone.trim(),
          },
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        checkoutUrl?: string;
        proformaNumber?: string;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        setSubmitError(data.error || 'Eroare la trimiterea campaniei.');
        return;
      }

      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }

      showToast(
        `Campania a fost înregistrată (Proformă ${data.proformaNumber || ''}) și trimisă la moderare!`
      );
      router.push('/cont/reclamele-mele');
    } catch {
      setSubmitError('Eroare de rețea. Încearcă din nou.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-[1200px] px-4 pt-5 pb-[calc(96px+env(safe-area-inset-bottom))] lg:px-6 lg:pt-8 lg:pb-[104px]">
      {/* Hero + Trust Bar */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
            <Sparkles className="h-3.5 w-3.5" />
            Zoona Ads · Publicitate B2B
          </span>
          {currentUser ? (
            <Link
              href="/cont/reclamele-mele"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] transition hover:border-blue-500 hover:text-blue-600"
            >
              Campaniile mele
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </div>

        <h1 className="mt-4 font-heading text-2xl font-extrabold tracking-tight text-[var(--text)] sm:text-4xl">
          Ajungi direct la cumpărătorii din orașul sau categoria ta
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">
          Prețuri transparente la jumătate față de marile portaluri, targetare pe județ și
          categorie, statistici zilnice reale și zero costuri ascunse.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-2.5 border-t border-[var(--border)] pt-4 text-xs text-[var(--text-muted)] sm:grid-cols-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>PIXEL WEBAPP S.R.L. · Neplătitor de TVA (prețuri finale)</span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
            <span>Plată cu cardul (Stripe) sau Factură Proformă</span>
          </div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-blue-600" />
            <span>Mod Banner (2× Retina) sau Nativ cu 6 butoane CTA</span>
          </div>
        </div>
      </section>

      {/* Interactive 4-Slot Gallery */}
      <section className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-7">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-lg font-bold text-[var(--text)] sm:text-xl">
              Galerie interactivă a formatelor
            </h2>
            <p className="text-xs text-[var(--text-muted)] sm:text-sm">
              Comută între Desktop / Mobil și Mod Banner / Nativ pentru fiecare amplasare.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-1">
              <button
                type="button"
                onClick={() => setGalleryDevice('desktop')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  galleryDevice === 'desktop'
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setGalleryDevice('mobile')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  galleryDevice === 'mobile'
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                Mobil
              </button>
            </div>

            <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-1">
              <button
                type="button"
                onClick={() => setGalleryMode('native')}
                className={`inline-flex min-h-[38px] items-center rounded-lg px-3 text-xs font-semibold transition ${
                  galleryMode === 'native'
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Mod Nativ
              </button>
              <button
                type="button"
                onClick={() => setGalleryMode('banner')}
                className={`inline-flex min-h-[38px] items-center rounded-lg px-3 text-xs font-semibold transition ${
                  galleryMode === 'banner'
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Mod Banner
              </button>
              <button
                type="button"
                onClick={() => setGalleryMode('video')}
                className={`inline-flex min-h-[38px] items-center rounded-lg px-3 text-xs font-semibold transition ${
                  galleryMode === 'video'
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Mod Video
              </button>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {SLOT_ORDER.map((id) => {
            const m = AD_SLOTS_META[id];
            const active = gallerySlot === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setGallerySlot(id)}
                className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? 'border-[#2563EB] bg-[#2563EB] text-white'
                    : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:border-blue-400'
                }`}
              >
                {m.shortName}
              </button>
            );
          })}
        </div>

        <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <span>
              <strong className="text-[var(--text)]">{AD_SLOTS_META[gallerySlot].name}</strong> —{' '}
              {AD_SLOTS_META[gallerySlot].placementLabel}
            </span>
            <span>
              Dimensiuni recomandate:{' '}
              <strong className="text-[var(--text)]">
                {galleryDevice === 'desktop'
                  ? AD_SLOTS_META[gallerySlot].desktopDimensions
                  : AD_SLOTS_META[gallerySlot].mobileDimensions}
              </strong>
            </span>
          </div>

          <div
            className={
              galleryDevice === 'mobile'
                ? 'mx-auto max-w-[360px] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3'
                : 'mx-auto max-w-[920px]'
            }
          >
            <AdCreativeRenderer
              campaign={gallerySampleCampaign}
              slot={(gallerySlot === 'combo' ? 'in_feed' : gallerySlot) as SingleAdSlotId}
              viewportOverride={galleryDevice}
            />
          </div>
        </div>
      </section>

      {/* Ghid dimensiuni bannere proprii (Mod A) */}
      <section className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-lg font-bold text-[var(--text)] sm:text-xl">
              Dimensiuni recomandate pentru bannere grafice (Mod A)
            </h2>
            <p className="text-xs text-[var(--text-muted)] sm:text-sm">
              Dacă încarci propriul banner grafic (în loc de Mod B Nativ), folosește dimensiunile 2×
              de mai jos pentru claritate maximă pe Retina.
            </p>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="mt-4 hidden overflow-hidden rounded-2xl border border-[#E5E7EB] dark:border-[#1F2937] md:block">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[var(--surface-muted)] text-xs font-bold uppercase tracking-wide text-[var(--text-muted)] dark:border-[#1F2937]">
                <th className="px-4 py-3">Poziționare</th>
                <th className="px-4 py-3">Desktop 2× &amp; raport</th>
                <th className="px-4 py-3">Mobil 2× &amp; raport</th>
                <th className="px-4 py-3">Greutate max</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#1F2937]">
              {AD_BANNER_DIMENSIONS_GUIDE.map((row) => (
                <tr key={row.slot} className="bg-[var(--surface)]">
                  <td className="px-4 py-3 font-semibold text-[var(--text)]">{row.label}</td>
                  <td className="px-4 py-3 font-mono text-xs text-[var(--text)]">{row.desktop}</td>
                  <td className="px-4 py-3 font-mono text-xs text-[var(--text)]">{row.mobile}</td>
                  <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{row.maxWeight}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Stacked Cards (< 768px) */}
        <div className="mt-4 space-y-2.5 md:hidden">
          {AD_BANNER_DIMENSIONS_GUIDE.map((row) => (
            <div
              key={row.slot}
              className="rounded-2xl border border-[#E5E7EB] bg-[var(--surface-muted)] p-3.5 text-xs dark:border-[#1F2937]"
            >
              <p className="font-heading text-sm font-bold text-[var(--text)]">{row.label}</p>
              <div className="mt-2 space-y-1">
                <p className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)]">Desktop 2×:</span>
                  <span className="font-mono font-semibold text-[var(--text)]">{row.desktop}</span>
                </p>
                <p className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)]">Mobil 2×:</span>
                  <span className="font-mono font-semibold text-[var(--text)]">{row.mobile}</span>
                </p>
                <p className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)]">Format:</span>
                  <span className="font-medium text-[var(--text-muted)]">{row.maxWeight}</span>
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* 3 Sfaturi scurte */}
        <div className="mt-4 grid grid-cols-1 gap-2 border-t border-[var(--border)] pt-4 text-xs text-[var(--text-muted)]">
          <p className="flex items-start gap-2">
            <Maximize2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
            <span>
              <strong className="text-[var(--text)]">Lasă liber colțul dreapta-sus</strong> (140×44
              px desktop / 100×36 px mobil) pentru eticheta discretă <code>Sponsorizat</code>.
            </span>
          </p>
          <p className="flex items-start gap-2">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
            <span>
              <strong className="text-[var(--text)]">Text mare și contrast bun:</strong> max 1
              titlu scurt + 1 apel la acțiune; evită fonturile mici pe varianta de mobil.
            </span>
          </p>
          <p className="flex items-start gap-2">
            <Zap className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
            <span>
              <strong className="text-[var(--text)]">Format rapid:</strong> WebP, PNG sau JPG,
              maxim <strong>300 KB</strong> per fișier (fără GIF-uri animate).
            </span>
          </p>
        </div>
      </section>

      {/* 4-Step Campaign Wizard + Live Calculator */}
      <section id="configurator" className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-7 lg:col-span-8">
          {/* Stepper */}
          <div className="mb-6 grid grid-cols-4 gap-2">
            {[
              { n: 1, label: '1. Pachet' },
              { n: 2, label: '2. Creativ' },
              { n: 3, label: '3. Firmă' },
              { n: 4, label: '4. Plată' },
            ].map((s) => (
              <button
                key={s.n}
                type="button"
                onClick={() => setWizardStep(s.n as 1 | 2 | 3 | 4)}
                className={`min-h-[44px] rounded-xl border px-2 py-2 text-xs font-bold transition ${
                  wizardStep === s.n
                    ? 'border-[#2563EB] bg-[#2563EB] text-white'
                    : wizardStep > s.n
                      ? 'border-emerald-500/40 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300'
                      : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {/* STEP 1: Slot, Billing, Targeting, Duration, Promo */}
          {wizardStep === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-heading text-base font-bold text-[var(--text)]">
                  Alege amplasarea reclamei
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {SLOT_ORDER.map((id) => {
                    const m = AD_SLOTS_META[id];
                    const selected = slot === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setSlot(id)}
                        className={`flex min-h-[44px] flex-col items-start rounded-2xl border p-3.5 text-left transition ${
                          selected
                            ? 'border-[#2563EB] bg-blue-50/70 ring-2 ring-[#2563EB]/20 dark:bg-blue-950/30'
                            : 'border-[var(--border)] bg-[var(--surface)] hover:border-blue-300'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[var(--text)]">{m.name}</span>
                          {m.badge ? (
                            <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
                              {m.badge}
                            </span>
                          ) : null}
                        </div>
                        <span className="mt-1 text-xs text-[var(--text-muted)]">
                          Local: {m.localPriceRon30d} RON/30 zile · Național: {m.nationalPriceEur} €/{m.nationalBaseDays} zile
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-bold text-[var(--text)]">Model de tarifare</h3>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {[
                    { id: 'fixed' as const, label: 'Pachet Fix (Perioadă)', disabled: false },
                    {
                      id: 'cpm' as const,
                      label: `CPM (${slotMeta.cpmEur ?? '—'} €/1000 afișări)`,
                      disabled: !slotMeta.supportsCpmCpc,
                    },
                    {
                      id: 'cpc' as const,
                      label: `CPC (${slotMeta.cpcEur ?? '—'} €/click)`,
                      disabled: !slotMeta.supportsCpmCpc,
                    },
                  ].map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      disabled={b.disabled}
                      onClick={() => setBillingModel(b.id)}
                      className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        effectiveBillingModel === b.id
                          ? 'border-[#2563EB] bg-[#2563EB] text-white'
                          : b.disabled
                            ? 'cursor-not-allowed border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)] opacity-50'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              {effectiveBillingModel === 'fixed' ? (
                <>
                  <div>
                    <h3 className="text-sm font-bold text-[var(--text)]">Acoperire geografică</h3>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {[
                        { id: 'local_single' as const, label: '1 Județ (RON)' },
                        { id: 'local_multi' as const, label: '2–5 Județe (-15% la 3–5)' },
                        { id: 'national' as const, label: 'Național (Toată țara · €)' },
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setTargetingScope(t.id)}
                          className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                            targetingScope === t.id
                              ? 'border-[#2563EB] bg-[#2563EB] text-white'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    {targetingScope !== 'national' && (
                      <div className="mt-3 max-h-40 overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-3">
                        <div className="flex flex-wrap gap-1.5">
                          {ALL_COUNTIES.map((ct) => {
                            const active = selectedCounties.includes(ct);
                            return (
                              <button
                                key={ct}
                                type="button"
                                onClick={() => toggleCounty(ct)}
                                className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                                  active
                                    ? 'border-[#2563EB] bg-[#2563EB] text-white'
                                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                                }`}
                              >
                                {ct}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-[var(--text)]">Durată campanie</h3>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {DURATION_CHOICES.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setDurationDays(d)}
                          className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                            durationDays === d
                              ? 'border-[#2563EB] bg-[#2563EB] text-white'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                          }`}
                        >
                          {d} zile
                          {d === 60 ? ' (-15%)' : d === 30 && targetingScope === 'national' ? ' (-10%)' : ''}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div>
                  <label className="block text-sm font-bold text-[var(--text)]">
                    Buget campanie (€, minim {MIN_BUDGET_EUR} €)
                  </label>
                  <input
                    type="number"
                    min={MIN_BUDGET_EUR}
                    max={5000}
                    value={budgetEur}
                    onChange={(e) => setBudgetEur(Math.max(MIN_BUDGET_EUR, Number(e.target.value) || MIN_BUDGET_EUR))}
                    className="mt-2 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-base text-[var(--text)]"
                  />
                </div>
              )}

              <div>
                <h3 className="text-sm font-bold text-[var(--text)]">Categorii țintite</h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleCategory('all')}
                    className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      selectedCategories.includes('all')
                        ? 'border-[#2563EB] bg-[#2563EB] text-white'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                    }`}
                  >
                    Toate categoriile
                  </button>
                  {CATEGORIES.map((cat) => {
                    const active = selectedCategories.includes(cat.slug);
                    return (
                      <button
                        key={cat.slug}
                        type="button"
                        onClick={() => toggleCategory(cat.slug)}
                        className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-medium ${
                          active
                            ? 'border-[#2563EB] bg-[#2563EB] text-white'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                        }`}
                      >
                        {cat.shortName || cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setWizardStep(2)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
                >
                  Continuă la Creativ
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Creative + Live Preview */}
          {wizardStep === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-heading text-base font-bold text-[var(--text)]">
                  Mod de afișare & Creativ
                </h2>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setDisplayMode('native')}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      displayMode === 'native'
                        ? 'border-[#2563EB] bg-[#2563EB] text-white'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-blue-400'
                    }`}
                  >
                    Mod B · Nativ Zoona
                  </button>
                  <button
                    type="button"
                    onClick={() => setDisplayMode('banner')}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      displayMode === 'banner'
                        ? 'border-[#2563EB] bg-[#2563EB] text-white'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-blue-400'
                    }`}
                  >
                    Mod A · Banner Poză
                  </button>
                  <button
                    type="button"
                    onClick={() => setDisplayMode('video')}
                    className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      displayMode === 'video'
                        ? 'border-[#2563EB] bg-[#2563EB] text-white'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-blue-400'
                    }`}
                  >
                    <Video className="h-3.5 w-3.5" />
                    Mod C · Video
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">
                    Nume brand / firmă afișat *
                  </label>
                  <input
                    type="text"
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    placeholder="ex. AutoHaus România"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-base text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">
                    Titlu reclamă *
                  </label>
                  <input
                    type="text"
                    maxLength={90}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="ex. Finanțare 0% avans pentru mașini verificate"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-base text-[var(--text)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text)]">
                  Subtitlu / descriere scurtă
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="ex. Garanție 24 luni · Livrare în toată țara"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-base text-[var(--text)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text)]">
                  Acțiune buton (CTA) *
                </label>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {AD_CTA_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setCtaType(opt.id)}
                      className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold ${
                        ctaType === opt.id
                          ? 'border-[#2563EB] bg-[#2563EB] text-white'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">
                    Destinație CTA (URL sau telefon) *
                  </label>
                  <input
                    type="text"
                    value={ctaValue}
                    onChange={(e) => setCtaValue(e.target.value)}
                    placeholder={
                      AD_CTA_OPTIONS.find((o) => o.id === ctaType)?.placeholder || 'https://...'
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-base text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">
                    Text personalizat buton
                  </label>
                  <input
                    type="text"
                    value={ctaButtonText}
                    onChange={(e) => setCtaButtonText(e.target.value)}
                    placeholder={
                      AD_CTA_OPTIONS.find((o) => o.id === ctaType)?.defaultButtonText || ''
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-base text-[var(--text)]"
                  />
                </div>
              </div>

              {displayMode === 'native' && (
                <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text)]">
                      Stil card nativ (Mod B)
                    </h3>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {AD_NATIVE_BG_STYLES.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setBgStyle(st.id)}
                          className={`min-h-[44px] rounded-xl border p-2.5 text-left transition ${
                            bgStyle === st.id
                              ? 'border-[#2563EB] bg-[var(--surface)] ring-2 ring-[#2563EB]/20'
                              : 'border-[var(--border)] bg-[var(--surface)]/70'
                          }`}
                        >
                          <p className="text-xs font-bold text-[var(--text)]">{st.label}</p>
                          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                            {st.description}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text)]">
                      Culoare buton CTA (contrast automat AA)
                    </h3>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {AD_CTA_COLOR_PRESETS.map((preset) => {
                        const active = ctaColor.toUpperCase() === preset.hex;
                        return (
                          <button
                            key={preset.hex}
                            type="button"
                            onClick={() => setCtaColor(preset.hex)}
                            title={preset.label}
                            aria-label={preset.label}
                            className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                              active
                                ? 'border-[#2563EB] bg-[var(--surface)] ring-2 ring-[#2563EB]/25'
                                : 'border-[var(--border)] bg-[var(--surface)]'
                            }`}
                          >
                            <span
                              className="h-4 w-4 shrink-0 rounded-full border border-black/15"
                              style={{ backgroundColor: preset.hex }}
                            />
                            <span className="text-[var(--text)]">{preset.label}</span>
                          </button>
                        );
                      })}
                      <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)]">
                        <input
                          type="color"
                          value={ctaColor}
                          onChange={(e) => setCtaColor(e.target.value.toUpperCase())}
                          className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                        />
                        <span className="font-mono">{ctaColor.toUpperCase()}</span>
                      </label>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text)]">
                      Logo firmă (opțional · JPG/PNG/WebP, max 300 KB)
                    </h3>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      {logoUrl ? (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5">
                          <img
                            src={logoUrl}
                            alt="Logo firmă"
                            className="h-full w-full object-contain"
                          />
                        </div>
                      ) : null}
                      <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text)]">
                        {uploadingField === 'logo' ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Upload className="h-4 w-4" />
                        )}
                        <span>{logoUrl ? 'Schimbă logo' : 'Încarcă logo'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => void handleImageUpload('logo', e.target.files?.[0])}
                        />
                      </label>
                      {logoUrl ? (
                        <button
                          type="button"
                          onClick={() => setLogoUrl('')}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-red-300 bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Șterge logo
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              )}

              {displayMode === 'banner' && (
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F1F5F9] p-3.5 text-sm text-[#0F172A] dark:border-[#1F2937] dark:bg-[#1E293B] dark:text-[#F8FAFC]">
                  <p className="flex items-start gap-2 leading-relaxed">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
                    <span>
                      Recomandat pentru <strong>{slotMeta.name}</strong>: Desktop{' '}
                      <strong className="font-mono">{slotMeta.desktopDimensions}</strong> • Mobil{' '}
                      <strong className="font-mono">{slotMeta.mobileDimensions}</strong> •
                      WebP/PNG/JPG, max 300 KB.
                    </span>
                  </p>
                </div>
              )}

              {/* Image Uploads (max 300 KB) */}
              {isUnifiedSingleBannerSlot ? (
                <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-muted)] p-4">
                  <p className="text-xs font-bold text-[var(--text)]">
                    Imagine Banner Desktop &amp; Mobil ({slotMeta.mobileDimensions})
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Același banner 720×200 px (raport 18:5) este folosit atât pe mobil, cât și pe desktop (sub cardul vânzătorului). JPG, PNG sau WebP · max 300 KB
                  </p>
                  <label className="mt-3 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text)]">
                    {uploadingField === 'mobile' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    <span>
                      {mobileImageUrl || desktopImageUrl
                        ? 'Schimbă imaginea'
                        : 'Încarcă Banner (720×200 px)'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => void handleImageUpload('mobile', e.target.files?.[0])}
                    />
                  </label>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
                    <p className="text-xs font-bold text-[var(--text)]">
                      Imagine Desktop ({slotMeta.desktopDimensions})
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      JPG, PNG sau WebP · max 300 KB
                    </p>
                    <label className="mt-2.5 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text)]">
                      {uploadingField === 'desktop' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4" />
                      )}
                      <span>{desktopImageUrl ? 'Schimbă imaginea' : 'Încarcă Desktop'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => void handleImageUpload('desktop', e.target.files?.[0])}
                      />
                    </label>
                  </div>

                  <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
                    <p className="text-xs font-bold text-[var(--text)]">
                      Imagine Mobil ({slotMeta.mobileDimensions})
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      JPG, PNG sau WebP · max 300 KB
                    </p>
                    <label className="mt-2.5 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text)]">
                      {uploadingField === 'mobile' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4" />
                      )}
                      <span>{mobileImageUrl ? 'Schimbă imaginea' : 'Încarcă Mobil'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => void handleImageUpload('mobile', e.target.files?.[0])}
                      />
                    </label>
                  </div>
                </div>
              )}

              {hasSingleBannerImage && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-100">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div className="space-y-2.5">
                      <p className="leading-relaxed">
                        Ai încărcat doar bannerul pentru{' '}
                        <strong>{desktopImageUrl ? 'Desktop' : 'Mobil'}</strong>. Pe celălalt
                        dispozitiv, imaginea va fi decupată automat din cauza diferenței de raport,
                        iar textul sau marginile pot fi tăiate. Pentru aspect optim, recomandăm să
                        încarci ambele variante — sau poți folosi Mod B (Banner Nativ), care se
                        adaptează automat.
                      </p>
                      <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-amber-300/80 bg-white/80 px-3 py-2 font-semibold text-amber-950 dark:border-amber-800/80 dark:bg-slate-900/60 dark:text-amber-100">
                        <input
                          type="checkbox"
                          checked={singleImageAck}
                          onChange={(e) => {
                            setSingleImageAck(e.target.checked);
                            if (e.target.checked) setStep2Error('');
                          }}
                          className="h-4 w-4 shrink-0 rounded accent-amber-600"
                        />
                        <span>
                          Am înțeles că bannerul poate fi decupat pe celălalt dispozitiv și sunt de
                          acord să continui cu o singură imagine.
                        </span>
                      </label>
                    </div>
                  </div>
                </div>
              )}


              {displayMode === 'video' && (
                <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4">
                  <div>
                    <p className="text-xs font-bold text-[var(--text)]">
                      Sursă video (Mod C)
                    </p>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => {
                          setVideoSource('upload');
                          setStep2Error('');
                        }}
                        className={`flex min-h-[48px] items-center gap-2.5 rounded-xl border px-3.5 py-2 text-left text-xs font-bold transition ${
                          videoSource === 'upload'
                            ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:bg-blue-500/20 dark:text-blue-300'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                        }`}
                      >
                        <Upload className="h-4 w-4 shrink-0" />
                        <span>
                          Upload Video scurt (recomandat)
                          <span className="block text-[11px] font-normal text-[var(--text-muted)]">
                            MP4 / WebM · max 8 MB · 6–15 sec · autoplay silențios
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setVideoSource('youtube');
                          setStep2Error('');
                        }}
                        className={`flex min-h-[48px] items-center gap-2.5 rounded-xl border px-3.5 py-2 text-left text-xs font-bold transition ${
                          videoSource === 'youtube'
                            ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:bg-blue-500/20 dark:text-blue-300'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                        }`}
                      >
                        <Play className="h-4 w-4 shrink-0 text-red-600" />
                        <span>
                          Link YouTube (opțiune secundară)
                          <span className="block text-[11px] font-normal text-[var(--text-muted)]">
                            Încărcare lazy (thumbnail + Play · youtube-nocookie)
                          </span>
                        </span>
                      </button>
                    </div>
                  </div>

                  {videoSource === 'upload' ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <p className="text-xs font-bold text-[var(--text)]">
                          Fișier video (MP4 / WebM, max 8 MB) *
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          Recomandat 6–15 secunde. Redare automată fără sunet cu buton Mute/Unmute.
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-bold text-[var(--text)] hover:border-blue-400">
                            {uploadingField === 'video' ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Upload className="h-4 w-4" />
                            )}
                            <span>{videoUrl ? 'Schimbă videoclipul' : 'Încarcă MP4 / WebM'}</span>
                            <input
                              type="file"
                              accept="video/mp4,video/webm"
                              className="hidden"
                              onChange={(e) => void handleVideoUpload(e.target.files?.[0])}
                            />
                          </label>
                          {videoUrl && (
                            <button
                              type="button"
                              onClick={() => setVideoUrl('')}
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-rose-200 px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Elimină
                            </button>
                          )}
                        </div>
                        {videoUrl && (
                          <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Video încărcat în R2 și pregătit pentru previzualizare
                          </p>
                        )}
                      </div>

                      <div>
                        <p className="text-xs font-bold text-[var(--text)]">
                          Imagine copertă / poster (opțional, max 300 KB)
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          Afișată instant înainte ca videoclipul să pornească pe conexiuni lente.
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-bold text-[var(--text)] hover:border-blue-400">
                            {uploadingField === 'poster' ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Upload className="h-4 w-4" />
                            )}
                            <span>{videoPosterUrl ? 'Schimbă coperta' : 'Încarcă poster'}</span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="hidden"
                              onChange={(e) => void handleImageUpload('poster', e.target.files?.[0])}
                            />
                          </label>
                          {videoPosterUrl && (
                            <button
                              type="button"
                              onClick={() => setVideoPosterUrl('')}
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-rose-200 px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Elimină
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-bold text-[var(--text)]">
                        Link YouTube *
                      </label>
                      <input
                        type="url"
                        value={youtubeUrl}
                        onChange={(e) => {
                          setYoutubeUrl(e.target.value);
                          setStep2Error('');
                        }}
                        placeholder="https://www.youtube.com/watch?v=... sau https://youtu.be/... sau /shorts/..."
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-base text-[var(--text)]"
                      />
                      {youtubeUrl.trim() && (
                        extractYoutubeVideoId(youtubeUrl) ? (
                          <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Video YouTube valid detectat (ID: {extractYoutubeVideoId(youtubeUrl)}) — randare lazy pe mobil și desktop.
                          </p>
                        ) : (
                          <p className="mt-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                            Link YouTube invalid. Folosește youtube.com/watch?v=..., youtu.be/... sau youtube.com/shorts/...
                          </p>
                        )
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Live Preview Box */}
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text)]">
                    Previzualizare Live
                  </span>
                  <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
                    <button
                      type="button"
                      onClick={() => setPreviewDevice('desktop')}
                      className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold ${
                        previewDevice === 'desktop'
                          ? 'bg-[#2563EB] text-white'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      Desktop
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewDevice('mobile')}
                      className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold ${
                        previewDevice === 'mobile'
                          ? 'bg-[#2563EB] text-white'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      Mobil
                    </button>
                  </div>
                </div>
                <div className={previewDevice === 'mobile' ? 'mx-auto max-w-[350px]' : ''}>
                  <AdCreativeRenderer
                    campaign={livePreviewCampaign}
                    slot={(slot === 'combo' ? 'in_feed' : slot) as SingleAdSlotId}
                    viewportOverride={previewDevice}
                  />
                </div>
              </div>

              {step2Error ? (
                <div
                  role="alert"
                  className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
                >
                  {step2Error}
                </div>
              ) : null}

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setWizardStep(1)}
                  className="min-h-[44px] rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--text)]"
                >
                  Înapoi
                </button>
                <button
                  type="button"
                  onClick={handleStep2Next}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white"
                >
                  Continuă la Date Firmă
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Company Billing + CUI ANAF lookup */}
          {wizardStep === 3 && (
            <div className="space-y-5">
              <h2 className="font-heading text-base font-bold text-[var(--text)]">
                Date firmă pentru facturare
              </h2>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-[var(--text)]">
                    CUI / CIF Firmă *
                  </label>
                  <input
                    type="text"
                    value={cui}
                    onChange={(e) => setCui(e.target.value)}
                    placeholder="ex. 12345678"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-base text-[var(--text)]"
                  />
                </div>
                <button
                  type="button"
                  disabled={anafLoading}
                  onClick={() => void handleLookupCui()}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#2563EB] px-4 py-2 text-xs font-bold text-[#2563EB] transition hover:bg-blue-50 dark:hover:bg-blue-950/30"
                >
                  {anafLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Building2 className="h-4 w-4" />
                  )}
                  Preia automat din ANAF
                </button>
              </div>
              {anafMessage ? (
                <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                  {anafMessage}
                </p>
              ) : null}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">
                    Denumire Firmă *
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-base text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">
                    Nr. Reg. Comerțului
                  </label>
                  <input
                    type="text"
                    value={regCom}
                    onChange={(e) => setRegCom(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-base text-[var(--text)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text)]">
                  Adresă sediu social
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-base text-[var(--text)]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">
                    Persoană contact
                  </label>
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-base text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">
                    Email facturare *
                  </label>
                  <input
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-base text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">
                    Telefon contact
                  </label>
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-base text-[var(--text)]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setWizardStep(2)}
                  className="min-h-[44px] rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--text)]"
                >
                  Înapoi
                </button>
                <button
                  type="button"
                  onClick={() => setWizardStep(4)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white"
                >
                  Continuă la Plată
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: Payment & Submit */}
          {wizardStep === 4 && (
            <div className="space-y-5">
              <h2 className="font-heading text-base font-bold text-[var(--text)]">
                Metodă de plată & Confirmare
              </h2>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('stripe')}
                  className={`flex min-h-[44px] items-start gap-3 rounded-2xl border p-4 text-left transition ${
                    paymentMethod === 'stripe'
                      ? 'border-[#2563EB] bg-blue-50/70 ring-2 ring-[#2563EB]/20 dark:bg-blue-950/30'
                      : 'border-[var(--border)] bg-[var(--surface)]'
                  }`}
                >
                  <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
                  <div>
                    <p className="text-sm font-bold text-[var(--text)]">
                      Plată online cu cardul (Stripe)
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      Confirmare instantă, intră imediat în moderare.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('proforma')}
                  className={`flex min-h-[44px] items-start gap-3 rounded-2xl border p-4 text-left transition ${
                    paymentMethod === 'proforma'
                      ? 'border-[#2563EB] bg-blue-50/70 ring-2 ring-[#2563EB]/20 dark:bg-blue-950/30'
                      : 'border-[var(--border)] bg-[var(--surface)]'
                  }`}
                >
                  <FileText className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <div>
                    <p className="text-sm font-bold text-[var(--text)]">
                      Factură Proformă (Transfer bancar)
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      Primești proforma pe email și plătești prin OP.
                    </p>
                  </div>
                </button>
              </div>

              {submitError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
                >
                  {submitError}
                </div>
              ) : null}

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setWizardStep(3)}
                  className="min-h-[44px] rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--text)]"
                >
                  Înapoi
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmitCampaign()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2563EB] px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[#1D4ED8] disabled:opacity-60"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  {currentUser
                    ? paymentMethod === 'stripe'
                      ? `Plătește ${quote.finalTotal} ${quote.currency}`
                      : `Emite Proformă (${quote.finalTotal} ${quote.currency})`
                    : 'Autentifică-te pentru a continua'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Quote Summary */}
        <aside className="lg:col-span-4">
          <div className="sticky top-20 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
            <h3 className="font-heading text-base font-bold text-[var(--text)]">
              Rezumat ofertă & Estimare
            </h3>

            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--text-muted)]">Format:</dt>
                <dd className="font-semibold text-[var(--text)]">{slotMeta.shortName}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--text-muted)]">Durată efectivă:</dt>
                <dd className="font-semibold text-[var(--text)]">
                  {quote.effectiveDurationDays} zile
                  {quote.bonusDays > 0 ? ` (+${quote.bonusDays} bonus)` : ''}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--text-muted)]">Subtotal:</dt>
                <dd className="font-semibold text-[var(--text)]">
                  {quote.subtotal} {quote.currency}
                </dd>
              </div>
              {quote.autoDiscountAmount > 0 && (
                <div className="flex items-center justify-between gap-2 text-emerald-600 dark:text-emerald-400">
                  <dt>{quote.autoDiscountLabel}:</dt>
                  <dd className="font-bold">
                    -{quote.autoDiscountAmount} {quote.currency}
                  </dd>
                </div>
              )}
              {quote.promoDiscountAmount > 0 && (
                <div className="flex items-center justify-between gap-2 text-emerald-600 dark:text-emerald-400">
                  <dt>Cod {quote.promoCode}:</dt>
                  <dd className="font-bold">
                    -{quote.promoDiscountAmount} {quote.currency}
                  </dd>
                </div>
              )}
            </dl>

            {/* Promo input */}
            <div className="mt-4 border-t border-[var(--border)] pt-4">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                <Tag className="h-3.5 w-3.5 text-blue-600" />
                Cod promoțional
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  placeholder="ex. ZOONA20"
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base uppercase text-[var(--text)]"
                />
                <button
                  type="button"
                  disabled={promoLoading}
                  onClick={() => void handleApplyPromo()}
                  className="min-h-[44px] shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-bold text-[var(--text)]"
                >
                  {promoLoading ? '...' : 'Aplică'}
                </button>
              </div>
              {promoError ? (
                <p className="mt-1 text-xs text-red-600">{promoError}</p>
              ) : null}
            </div>

            <div className="mt-4 border-t border-[var(--border)] pt-4">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-bold text-[var(--text)]">Total final:</span>
                <span className="font-heading text-2xl font-extrabold text-[#2563EB]">
                  {quote.finalTotal} {quote.currency}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                Echivalent ~{quote.currency === 'EUR' ? `${quote.finalTotalRon} RON` : `${quote.finalTotalEur} €`} · Neplătitor de TVA (preț final)
              </p>
            </div>

            {/* Honest Estimates Box */}
            <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 text-xs">
              <p className="flex items-center gap-1.5 font-bold text-[var(--text)]">
                <Info className="h-3.5 w-3.5 text-blue-600" />
                {quote.isExactVolumeEstimate ? 'Volum exact estimat' : 'Estimare realistă trafic'}
              </p>
              <p className="mt-1.5 text-[var(--text-muted)]">
                Afișări:{' '}
                <strong className="text-[var(--text)]">
                  {quote.estimatedImpressionsMin.toLocaleString('ro-RO')}
                  {quote.estimatedImpressionsMax > quote.estimatedImpressionsMin
                    ? ` – ${quote.estimatedImpressionsMax.toLocaleString('ro-RO')}`
                    : ''}
                </strong>
              </p>
              <p className="mt-0.5 text-[var(--text-muted)]">
                Click-uri:{' '}
                <strong className="text-[var(--text)]">
                  {quote.estimatedClicksMin.toLocaleString('ro-RO')}
                  {quote.estimatedClicksMax > quote.estimatedClicksMin
                    ? ` – ${quote.estimatedClicksMax.toLocaleString('ro-RO')}`
                    : ''}
                </strong>
              </p>
              {!quote.isExactVolumeEstimate && (
                <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
                  Interval orientativ bazat pe traficul curent Zoona.ro; nu reprezintă o garanție
                  fixă de volum.
                </p>
              )}
            </div>
          </div>
        </aside>
      </section>
    </main>
  );
}
