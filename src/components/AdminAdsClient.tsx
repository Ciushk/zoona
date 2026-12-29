'use client';

import {
  BarChart3,
  Check,
  ExternalLink,
  Eye,
  Loader2,
  Monitor,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  Smartphone,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AD_CTA_COLOR_PRESETS,
  AD_CTA_OPTIONS,
  AD_MODERATION_REASONS,
  AD_NATIVE_BG_STYLES,
  AD_SLOTS_META,
  DEFAULT_ADS_CONFIG,
  MAX_AD_VIDEO_BYTES,
  extractYoutubeVideoId,
  getCampaignStatusLabel,
  type AdCampaign,
  type AdCtaType,
  type AdDisplayMode,
  type AdNativeBgStyle,
  type AdPromoCode,
  type AdSlotId,
  type AdTrafficEstimateRange,
  type AdsGlobalConfig,
  type AdVideoSource,
  type SingleAdSlotId,
} from '@/lib/ads';
import { CATEGORIES } from '@/lib/categories';
import { auth } from '@/lib/firebase';
import { AdCreativeRenderer } from './AdSlot';
import { useMarketplace } from './MarketplaceProvider';

type AdminTab = 'moderation' | 'manual' | 'promos' | 'estimates';

export default function AdminAdsClient() {
  const { currentUser, authResolved, openAuthModal, showToast } = useMarketplace();
  const isAdminUser =
    currentUser?.role === 'admin' ||
    currentUser?.email?.toLowerCase() === 'eu.andrei89@gmail.com';

  const [tab, setTab] = useState<AdminTab>('moderation');
  const [config, setConfig] = useState<AdsGlobalConfig>(DEFAULT_ADS_CONFIG);
  const [campaigns, setCampaigns] = useState<AdCampaign[]>([]);
  const [promos, setPromos] = useState<AdPromoCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingFlag, setSavingFlag] = useState(false);

  // Moderation state
  const [statusFilter, setStatusFilter] = useState<string>('pending_review');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>(AD_MODERATION_REASONS[0]);

  // Manual campaign state
  const [mSlot, setMSlot] = useState<AdSlotId>('in_feed');
  const [mDisplayMode, setMDisplayMode] = useState<AdDisplayMode>('native');
  const [mBrand, setMBrand] = useState('');
  const [mTitle, setMTitle] = useState('');
  const [mSubtitle, setMSubtitle] = useState('');
  const [mBgStyle, setMBgStyle] = useState<AdNativeBgStyle>('light');
  const [mCtaColor, setMCtaColor] = useState('#1668F3');
  const [mLogoUrl, setMLogoUrl] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [mVideoSource, setMVideoSource] = useState<AdVideoSource>('upload');
  const [mVideoUrl, setMVideoUrl] = useState('');
  const [mYoutubeUrl, setMYoutubeUrl] = useState('');
  const [mVideoPosterUrl, setMVideoPosterUrl] = useState('');
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [mCtaType, setMCtaType] = useState<AdCtaType>('site');
  const [mCtaValue, setMCtaValue] = useState('');
  const [mDuration, setMDuration] = useState(30);
  const [mCategory, setMCategory] = useState('all');
  const [mPriceRon, setMPriceRon] = useState(0);
  const [creatingManual, setCreatingManual] = useState(false);

  // Promo CRUD state
  const [pCode, setPCode] = useState('');
  const [pType, setPType] = useState<'percent' | 'fixed' | 'bonus_days'>('percent');
  const [pValue, setPValue] = useState(20);
  const [pMaxUses, setPMaxUses] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [creatingPromo, setCreatingPromo] = useState(false);

  // Traffic estimates state
  const [estimatesDraft, setEstimatesDraft] = useState(DEFAULT_ADS_CONFIG.trafficEstimates);
  const [savingEstimates, setSavingEstimates] = useState(false);

  const loadAll = useCallback(async () => {
    if (!auth?.currentUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const headers = { Authorization: `Bearer ${token}` };
      const [cfgRes, campRes, promoRes] = await Promise.all([
        fetch('/api/admin/ads/config', { headers }),
        fetch('/api/admin/ads/campaigns', { headers }),
        fetch('/api/admin/ads/promos', { headers }),
      ]);
      if (cfgRes.ok) {
        const d = (await cfgRes.json()) as { config?: AdsGlobalConfig };
        if (d.config) {
          setConfig(d.config);
          setEstimatesDraft(d.config.trafficEstimates);
        }
      }
      if (campRes.ok) {
        const d = (await campRes.json()) as { campaigns?: AdCampaign[] };
        setCampaigns(Array.isArray(d.campaigns) ? d.campaigns : []);
      }
      if (promoRes.ok) {
        const d = (await promoRes.json()) as { promos?: AdPromoCode[] };
        setPromos(Array.isArray(d.promos) ? d.promos : []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authResolved && isAdminUser) {
      void loadAll();
    } else if (authResolved) {
      setLoading(false);
    }
  }, [authResolved, isAdminUser, loadAll]);

  async function toggleGlobalFlag(
    key: 'adSlotsVisible' | 'publicPageLinked' | 'adminPreviewOnly'
  ) {
    if (!auth?.currentUser) return;
    setSavingFlag(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const currentVal =
        key === 'adminPreviewOnly' ? config.adminPreviewOnly !== false : config[key];
      const nextVal = !currentVal;
      const res = await fetch('/api/admin/ads/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ [key]: nextVal }),
      });
      if (res.ok) {
        const data = (await res.json()) as { config: AdsGlobalConfig };
        setConfig(data.config);
        showToast('Configurația globală a fost actualizată.');
      }
    } finally {
      setSavingFlag(false);
    }
  }

  async function moderateCampaign(
    id: string,
    action: 'approve' | 'reject' | 'pause' | 'resume',
    reason?: string
  ) {
    if (!auth?.currentUser) return;
    const token = await auth.currentUser.getIdToken();
    const res = await fetch(`/api/admin/ads/campaigns/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action, rejectionReason: reason }),
    });
    if (res.ok) {
      showToast('Statusul campaniei a fost actualizat.');
      setRejectingId(null);
      await loadAll();
    } else {
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      showToast(d.error || 'Eroare la actualizare.');
    }
  }

  async function deleteCampaign(id: string) {
    if (!auth?.currentUser) return;
    const token = await auth.currentUser.getIdToken();
    const res = await fetch(`/api/admin/ads/campaigns/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast('Campania a fost ștearsă.');
      await loadAll();
    }
  }

  async function handleManualLogoUpload(file: File | undefined) {
    if (!file || !auth?.currentUser) return;
    if (file.size > 300 * 1024) {
      showToast('Logo-ul trebuie să aibă maxim 300 KB.');
      return;
    }
    setUploadingLogo(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const form = new FormData();
      form.append('file', file);
      form.append('variant', 'logo');
      const res = await fetch('/api/ads/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (res.ok && data.url) {
        setMLogoUrl(data.url);
        showToast('Logo încărcat!');
      } else {
        showToast(data.error || 'Eroare la încărcare logo.');
      }
    } finally {
      setUploadingLogo(false);
    }
  }


  async function handleManualVideoUpload(file?: File | null) {
    if (!file || !auth?.currentUser) return;
    const mime = file.type.toLowerCase();
    if (mime !== 'video/mp4' && mime !== 'video/webm') {
      showToast('Format video acceptat: MP4 sau WebM.');
      return;
    }
    if (file.size > MAX_AD_VIDEO_BYTES) {
      showToast('Videoclipul trebuie să aibă maxim 8 MB.');
      return;
    }
    setUploadingVideo(true);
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
      const data = (await res.json()) as { url?: string; error?: string };
      if (res.ok && data.url) {
        setMVideoUrl(data.url);
        showToast('Videoclip încărcat în R2!');
      } else {
        showToast(data.error || 'Eroare la încărcare video.');
      }
    } finally {
      setUploadingVideo(false);
    }
  }

  async function handleCreateManual() {
    if (!auth?.currentUser) return;
    setCreatingManual(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/admin/ads/campaigns', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          slot: mSlot,
          displayMode: mDisplayMode,
          brandName: mBrand,
          title: mTitle,
          subtitle: mSubtitle,
          bgStyle: mBgStyle,
          ctaColor: mCtaColor,
          logoUrl: mLogoUrl,
          ...(mDisplayMode === 'video'
            ? {
                videoSource: mVideoSource,
                videoUrl: mVideoSource === 'upload' ? mVideoUrl : '',
                youtubeUrl: mVideoSource === 'youtube' ? mYoutubeUrl.trim() : '',
                youtubeVideoId:
                  mVideoSource === 'youtube' ? extractYoutubeVideoId(mYoutubeUrl) || '' : '',
                videoPosterUrl: mVideoPosterUrl,
              }
            : {}),
          ctaType: mCtaType,
          ctaValue: mCtaValue,
          durationDays: mDuration,
          categories: [mCategory],
          counties: ['all'],
          customPriceRon: mPriceRon,
        }),
      });
      if (res.ok) {
        showToast('Campania manuală a fost creată și activată!');
        setMBrand('');
        setMTitle('');
        setMSubtitle('');
        setMLogoUrl('');
        setMVideoUrl('');
        setMYoutubeUrl('');
        setMVideoPosterUrl('');
        setMCtaValue('');
        setTab('moderation');
        setStatusFilter('active');
        await loadAll();
      } else {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        showToast(d.error || 'Eroare la creare.');
      }
    } finally {
      setCreatingManual(false);
    }
  }

  async function handleCreatePromo() {
    if (!auth?.currentUser) return;
    setCreatingPromo(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/admin/ads/promos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          code: pCode,
          type: pType,
          value: pValue,
          maxUses: pMaxUses ? Number(pMaxUses) : null,
          description: pDesc,
        }),
      });
      if (res.ok) {
        showToast('Codul promoțional a fost creat.');
        setPCode('');
        setPDesc('');
        await loadAll();
      } else {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        showToast(d.error || 'Eroare la creare cod.');
      }
    } finally {
      setCreatingPromo(false);
    }
  }

  async function togglePromoActive(code: string, active: boolean) {
    if (!auth?.currentUser) return;
    const token = await auth.currentUser.getIdToken();
    await fetch('/api/admin/ads/promos', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ code, active }),
    });
    await loadAll();
  }

  async function deletePromo(code: string) {
    if (!auth?.currentUser) return;
    const token = await auth.currentUser.getIdToken();
    await fetch(`/api/admin/ads/promos?code=${encodeURIComponent(code)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    await loadAll();
  }

  async function saveTrafficEstimates() {
    if (!auth?.currentUser) return;
    setSavingEstimates(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/admin/ads/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ trafficEstimates: estimatesDraft }),
      });
      if (res.ok) {
        showToast('Estimările de trafic au fost salvate.');
        await loadAll();
      }
    } finally {
      setSavingEstimates(false);
    }
  }

  const filteredCampaigns = useMemo(() => {
    if (statusFilter === 'all') return campaigns;
    return campaigns.filter((c) => c.status === statusFilter);
  }, [campaigns, statusFilter]);

  const globalStats = useMemo(() => {
    let impressions = 0;
    let clicks = 0;
    let revenueRon = 0;
    let activeCount = 0;
    for (const c of campaigns) {
      impressions += c.stats?.impressions || 0;
      clicks += c.stats?.clicks || 0;
      if (c.status === 'active' || c.status === 'scheduled' || c.status === 'expired') {
        revenueRon += c.finalTotalRon || 0;
      }
      if (c.status === 'active') activeCount += 1;
    }
    return { impressions, clicks, revenueRon, activeCount };
  }, [campaigns]);

  if (!authResolved) {
    return (
      <main className="mx-auto max-w-[1200px] px-4 py-8">
        <div className="h-40 animate-pulse rounded-3xl bg-[var(--surface-muted)]" />
      </main>
    );
  }

  if (!currentUser || !isAdminUser) {
    return (
      <main className="mx-auto max-w-[720px] px-4 py-12 text-center">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8">
          <h1 className="font-heading text-xl font-bold text-[var(--text)]">
            Acces restricționat — Admin Zoona.ro
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Această pagină este disponibilă exclusiv administratorilor platformei.
          </p>
          {!currentUser ? (
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white"
            >
              Autentificare
            </button>
          ) : null}
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[1200px] px-4 pt-5 pb-[calc(96px+env(safe-area-inset-bottom))] lg:px-6 lg:pb-[104px]">
      {/* Persistent Top Feature Flag Bar */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-blue-600" />
              <h1 className="font-heading text-xl font-extrabold text-[var(--text)]">
                Administrare Zoona Ads B2B
              </h1>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Controlează vizibilitatea globală în producție, moderează campanii și gestionează coduri promo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={savingFlag}
              onClick={() => void toggleGlobalFlag('adSlotsVisible')}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                config.adSlotsVisible
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]'
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  config.adSlotsVisible ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              Sloturi Live: {config.adSlotsVisible ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              disabled={savingFlag}
              onClick={() => void toggleGlobalFlag('publicPageLinked')}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                config.publicPageLinked
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]'
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  config.publicPageLinked ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              Link /publicitate: {config.publicPageLinked ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              disabled={savingFlag}
              onClick={() => void toggleGlobalFlag('adminPreviewOnly')}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                config.adminPreviewOnly !== false
                  ? 'border-blue-500 bg-blue-50 text-blue-800 dark:bg-blue-950/40 dark:text-blue-200'
                  : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]'
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  config.adminPreviewOnly !== false ? 'bg-blue-600' : 'bg-slate-400'
                }`}
              />
              Preview live doar pentru eu.andrei89@gmail.com:{' '}
              {config.adminPreviewOnly !== false ? 'ON' : 'OFF'}
            </button>

            <Link
              href="/?adsPreview=1"
              target="_blank"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#2563EB] px-3.5 py-2 text-xs font-bold text-[#2563EB]"
            >
              <Eye className="h-3.5 w-3.5" />
              Preview Live (?adsPreview=1)
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border)] pt-3">
          {[
            { id: 'moderation' as const, label: `Moderare (${campaigns.length})` },
            { id: 'manual' as const, label: 'Campanie manuală' },
            { id: 'promos' as const, label: `Promoții & Coduri (${promos.length})` },
            { id: 'estimates' as const, label: 'Estimări trafic & Statistici' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[44px] rounded-xl px-4 py-2 text-xs font-bold transition ${
                tab === t.id
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-[var(--surface-muted)] text-[var(--text)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : (
        <>
          {/* TAB 1: MODERATION */}
          {tab === 'moderation' && (
            <section className="mt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'pending_review', label: 'În moderare' },
                    { id: 'active', label: 'Active' },
                    { id: 'scheduled', label: 'Programate' },
                    { id: 'rejected', label: 'Respinse' },
                    { id: 'all', label: 'Toate' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStatusFilter(f.id)}
                      className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                        statusFilter === f.id
                          ? 'border-[#2563EB] bg-[#2563EB] text-white'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('desktop')}
                    className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold ${
                      previewDevice === 'desktop' ? 'bg-[#2563EB] text-white' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <Monitor className="h-3.5 w-3.5" /> Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('mobile')}
                    className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold ${
                      previewDevice === 'mobile' ? 'bg-[#2563EB] text-white' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" /> Mobil
                  </button>
                </div>
              </div>

              {filteredCampaigns.length === 0 ? (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--text-muted)]">
                  Nicio campanie în acest filtru.
                </div>
              ) : (
                filteredCampaigns.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <span className="rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text)]">
                          {getCampaignStatusLabel(c.status)}
                        </span>
                        <h3 className="mt-1.5 font-heading text-base font-bold text-[var(--text)]">
                          {c.title} · {c.brandName}
                        </h3>
                        <p className="text-xs text-[var(--text-muted)]">
                          {AD_SLOTS_META[c.slot]?.shortName || c.slot} · {c.finalTotal} {c.currency} ·{' '}
                          {c.billing?.companyName} (CUI {c.billing?.cui}) · {c.paymentMethod}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {(c.status === 'pending_review' || c.status === 'pending_payment') && (
                          <>
                            <button
                              type="button"
                              onClick={() => void moderateCampaign(c.id, 'approve')}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white"
                            >
                              <Check className="h-4 w-4" /> Aprobă
                            </button>
                            <button
                              type="button"
                              onClick={() => setRejectingId(c.id)}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white"
                            >
                              <X className="h-4 w-4" /> Respinge
                            </button>
                          </>
                        )}
                        {c.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => void moderateCampaign(c.id, 'pause')}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] px-3.5 py-2 text-xs font-bold text-[var(--text)]"
                          >
                            <Pause className="h-4 w-4" /> Pauzează
                          </button>
                        )}
                        {c.status === 'paused' && (
                          <button
                            type="button"
                            onClick={() => void moderateCampaign(c.id, 'resume')}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white"
                          >
                            <Play className="h-4 w-4" /> Reia
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void deleteCampaign(c.id)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-red-300 px-3 py-2 text-xs font-semibold text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {rejectingId === c.id && (
                      <div className="mt-3 flex flex-col gap-2 rounded-2xl border border-red-200 bg-red-50 p-3 dark:border-red-900 dark:bg-red-950/30 sm:flex-row">
                        <select
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                        >
                          {AD_MODERATION_REASONS.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void moderateCampaign(c.id, 'reject', rejectReason)}
                          className="min-h-[44px] rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white"
                        >
                          Confirmă respingerea
                        </button>
                      </div>
                    )}

                    <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-3">
                      <div className={previewDevice === 'mobile' ? 'mx-auto max-w-[350px]' : ''}>
                        <AdCreativeRenderer
                          campaign={c}
                          slot={(c.slot === 'combo' ? 'in_feed' : c.slot) as SingleAdSlotId}
                          viewportOverride={previewDevice}
                        />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {/* TAB 2: MANUAL CAMPAIGN */}
          {tab === 'manual' && (
            <section className="mt-5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
              <h2 className="font-heading text-base font-bold text-[var(--text)]">
                Creează campanie manuală (activare directă)
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">Slot</label>
                  <select
                    value={mSlot}
                    onChange={(e) => setMSlot(e.target.value as AdSlotId)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                  >
                    {Object.values(AD_SLOTS_META).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">Mod</label>
                  <select
                    value={mDisplayMode}
                    onChange={(e) => setMDisplayMode(e.target.value as AdDisplayMode)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                  >
                    <option value="native">Mod B · Nativ Zoona</option>
                    <option value="banner">Mod A · Banner Poză</option>
                    <option value="video">Mod C · Video (MP4/WebM sau YouTube)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">Brand *</label>
                  <input
                    type="text"
                    value={mBrand}
                    onChange={(e) => setMBrand(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">Titlu *</label>
                  <input
                    type="text"
                    value={mTitle}
                    onChange={(e) => setMTitle(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">Subtitlu</label>
                  <input
                    type="text"
                    value={mSubtitle}
                    onChange={(e) => setMSubtitle(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">Tip CTA</label>
                  <select
                    value={mCtaType}
                    onChange={(e) => setMCtaType(e.target.value as AdCtaType)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                  >
                    {AD_CTA_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">Destinație CTA *</label>
                  <input
                    type="text"
                    value={mCtaValue}
                    onChange={(e) => setMCtaValue(e.target.value)}
                    placeholder="https://... sau 0722..."
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">Categorie</label>
                  <select
                    value={mCategory}
                    onChange={(e) => setMCategory(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                  >
                    <option value="all">Toate categoriile</option>
                    {CATEGORIES.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">Durată (zile)</label>
                  <input
                    type="number"
                    value={mDuration}
                    onChange={(e) => setMDuration(Number(e.target.value) || 30)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text)]">Preț RON (0 = barter/gratuit)</label>
                  <input
                    type="number"
                    value={mPriceRon}
                    onChange={(e) => setMPriceRon(Number(e.target.value) || 0)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                  />
                </div>
              </div>

              {mDisplayMode === 'native' && (
                <div className="mt-5 space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wide text-[var(--text)]">
                      Stil fundal (Mod Nativ)
                    </label>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {AD_NATIVE_BG_STYLES.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setMBgStyle(st.id)}
                          className={`min-h-[44px] rounded-xl border p-2.5 text-left transition ${
                            mBgStyle === st.id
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
                    <label className="block text-xs font-bold uppercase tracking-wide text-[var(--text)]">
                      Culoare buton CTA
                    </label>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {AD_CTA_COLOR_PRESETS.map((preset) => (
                        <button
                          key={preset.hex}
                          type="button"
                          onClick={() => setMCtaColor(preset.hex)}
                          className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                            mCtaColor.toUpperCase() === preset.hex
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
                      ))}
                      <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)]">
                        <input
                          type="color"
                          value={mCtaColor}
                          onChange={(e) => setMCtaColor(e.target.value.toUpperCase())}
                          className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                        />
                        <span className="font-mono">{mCtaColor.toUpperCase()}</span>
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wide text-[var(--text)]">
                      Logo firmă (opțional · max 300 KB)
                    </label>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      {mLogoUrl ? (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5">
                          <img src={mLogoUrl} alt="Logo" className="h-full w-full object-contain" />
                        </div>
                      ) : null}
                      <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text)]">
                        {uploadingLogo ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Upload className="h-4 w-4" />
                        )}
                        <span>{mLogoUrl ? 'Schimbă logo' : 'Încarcă logo'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => void handleManualLogoUpload(e.target.files?.[0])}
                        />
                      </label>
                      {mLogoUrl ? (
                        <button
                          type="button"
                          onClick={() => setMLogoUrl('')}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-red-300 bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Șterge logo
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-bold text-[var(--text)]">Previzualizare</p>
                    <AdCreativeRenderer
                      campaign={{
                        id: 'admin-manual-preview',
                        slot: mSlot === 'combo' ? 'in_feed' : mSlot,
                        displayMode: mDisplayMode,
                        brandName: mBrand.trim() || 'Brand Partener',
                        title: mTitle.trim() || 'Titlu campanie manuală',
                        subtitle: mSubtitle.trim() || 'Subtitlu scurt al ofertei',
                        bgStyle: mBgStyle,
                        ctaColor: mCtaColor,
                        logoUrl: mLogoUrl || undefined,
                        ctaType: mCtaType,
                        ctaValue: mCtaValue.trim() || 'https://zoona.ro',
                      }}
                      slot={(mSlot === 'combo' ? 'in_feed' : mSlot) as SingleAdSlotId}
                    />
                  </div>
                </div>
              )}


              {mDisplayMode === 'video' && (
                <div className="mt-4 space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--text)]">
                        Sursă video (Mod C)
                      </label>
                      <select
                        value={mVideoSource}
                        onChange={(e) => setMVideoSource(e.target.value as AdVideoSource)}
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                      >
                        <option value="upload">Upload MP4 / WebM (max 8 MB, R2)</option>
                        <option value="youtube">Link YouTube (lazy embed)</option>
                      </select>
                    </div>
                    {mVideoSource === 'upload' ? (
                      <div>
                        <label className="block text-xs font-semibold text-[var(--text)]">
                          Fișier video (MP4 / WebM, max 8 MB) *
                        </label>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-bold text-[var(--text)] hover:border-blue-400">
                            {uploadingVideo ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Upload className="h-4 w-4" />
                            )}
                            <span>{mVideoUrl ? 'Schimbă video' : 'Încarcă MP4 / WebM'}</span>
                            <input
                              type="file"
                              accept="video/mp4,video/webm"
                              className="hidden"
                              onChange={(e) => void handleManualVideoUpload(e.target.files?.[0])}
                            />
                          </label>
                          {mVideoUrl && (
                            <button
                              type="button"
                              onClick={() => setMVideoUrl('')}
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-red-300 bg-[var(--surface)] px-3 text-xs font-semibold text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Șterge
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-semibold text-[var(--text)]">
                          Link YouTube *
                        </label>
                        <input
                          type="url"
                          value={mYoutubeUrl}
                          onChange={(e) => setMYoutubeUrl(e.target.value)}
                          placeholder="https://www.youtube.com/watch?v=... sau youtu.be/..."
                          className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                        />
                        {mYoutubeUrl.trim() && (
                          <p
                            className={`mt-1 text-[11px] font-semibold ${
                              extractYoutubeVideoId(mYoutubeUrl)
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {extractYoutubeVideoId(mYoutubeUrl)
                              ? `ID YouTube valid: ${extractYoutubeVideoId(mYoutubeUrl)}`
                              : 'Link YouTube invalid'}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-bold text-[var(--text)]">Previzualizare Video</p>
                    <AdCreativeRenderer
                      campaign={{
                        id: 'admin-manual-video-preview',
                        slot: mSlot === 'combo' ? 'in_feed' : mSlot,
                        displayMode: 'video',
                        brandName: mBrand.trim() || 'Brand Partener',
                        title: mTitle.trim() || 'Titlu campanie video',
                        subtitle: mSubtitle.trim() || 'Subtitlu scurt al ofertei',
                        ctaColor: mCtaColor,
                        ctaType: mCtaType,
                        ctaValue: mCtaValue.trim() || 'https://zoona.ro',
                        videoSource: mVideoSource,
                        videoUrl: mVideoUrl || undefined,
                        youtubeVideoId: extractYoutubeVideoId(mYoutubeUrl) || undefined,
                        videoPosterUrl: mVideoPosterUrl || undefined,
                      }}
                      slot={(mSlot === 'combo' ? 'in_feed' : mSlot) as SingleAdSlotId}
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={creatingManual}
                onClick={() => void handleCreateManual()}
                className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white"
              >
                <Plus className="h-4 w-4" />
                Publică campania manuală
              </button>
            </section>
          )}

          {/* TAB 3: PROMO CODES */}
          {tab === 'promos' && (
            <section className="mt-5 space-y-5">
              <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
                <h2 className="flex items-center gap-2 font-heading text-base font-bold text-[var(--text)]">
                  <Tag className="h-4 w-4 text-blue-600" />
                  Adaugă cod promoțional
                </h2>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-5">
                  <input
                    type="text"
                    placeholder="COD (ex. ZOONA20)"
                    value={pCode}
                    onChange={(e) => setPCode(e.target.value.toUpperCase())}
                    className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base uppercase text-[var(--text)]"
                  />
                  <select
                    value={pType}
                    onChange={(e) => setPType(e.target.value as 'percent' | 'fixed' | 'bonus_days')}
                    className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                  >
                    <option value="percent">Procent (%)</option>
                    <option value="fixed">Sumă fixă</option>
                    <option value="bonus_days">Zile bonus</option>
                  </select>
                  <input
                    type="number"
                    placeholder="Valoare"
                    value={pValue}
                    onChange={(e) => setPValue(Number(e.target.value) || 0)}
                    className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                  />
                  <input
                    type="number"
                    placeholder="Limită utilizări"
                    value={pMaxUses}
                    onChange={(e) => setPMaxUses(e.target.value)}
                    className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                  />
                  <button
                    type="button"
                    disabled={creatingPromo}
                    onClick={() => void handleCreatePromo()}
                    className="min-h-[44px] rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white"
                  >
                    Creează cod
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {promos.map((p) => (
                  <div
                    key={p.code}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
                  >
                    <div>
                      <span className="font-mono text-sm font-bold text-[var(--text)]">{p.code}</span>
                      <span className="ml-2 text-xs text-[var(--text-muted)]">
                        {p.type === 'percent'
                          ? `-${p.value}%`
                          : p.type === 'fixed'
                            ? `-${p.value}`
                            : `+${p.value} zile`}{' '}
                        · Utilizări: {p.usedCount || 0}
                        {p.maxUses ? `/${p.maxUses}` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void togglePromoActive(p.code, !p.active)}
                        className={`min-h-[40px] rounded-xl px-3 py-1.5 text-xs font-bold ${
                          p.active
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {p.active ? 'Activ' : 'Dezactivat'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void deletePromo(p.code)}
                        className="min-h-[40px] rounded-xl border border-red-300 px-3 py-1.5 text-xs text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* TAB 4: ESTIMATES & GLOBAL STATS */}
          {tab === 'estimates' && (
            <section className="mt-5 space-y-5">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-xs text-[var(--text-muted)]">Total Afișări</p>
                  <p className="mt-1 font-heading text-2xl font-extrabold text-[var(--text)]">
                    {globalStats.impressions.toLocaleString('ro-RO')}
                  </p>
                </div>
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-xs text-[var(--text-muted)]">Total Click-uri</p>
                  <p className="mt-1 font-heading text-2xl font-extrabold text-[var(--text)]">
                    {globalStats.clicks.toLocaleString('ro-RO')}
                  </p>
                </div>
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-xs text-[var(--text-muted)]">Campanii Active</p>
                  <p className="mt-1 font-heading text-2xl font-extrabold text-[var(--text)]">
                    {globalStats.activeCount}
                  </p>
                </div>
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-xs text-[var(--text-muted)]">Venit total (echiv. RON)</p>
                  <p className="mt-1 font-heading text-2xl font-extrabold text-[#2563EB]">
                    {globalStats.revenueRon.toLocaleString('ro-RO')} RON
                  </p>
                </div>
              </div>

              <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
                <h2 className="flex items-center gap-2 font-heading text-base font-bold text-[var(--text)]">
                  <BarChart3 className="h-4 w-4 text-blue-600" />
                  Intervale estimare trafic / zi (afișate în /publicitate)
                </h2>
                <div className="mt-4 space-y-3">
                  {(Object.keys(estimatesDraft) as AdSlotId[]).map((slotId) => {
                    const est: AdTrafficEstimateRange = estimatesDraft[slotId];
                    return (
                      <div
                        key={slotId}
                        className="grid grid-cols-1 gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 sm:grid-cols-5 sm:items-center"
                      >
                        <span className="text-xs font-bold text-[var(--text)]">
                          {AD_SLOTS_META[slotId].shortName}
                        </span>
                        <input
                          type="number"
                          value={est.minImpressionsPerDay}
                          onChange={(e) =>
                            setEstimatesDraft((prev) => ({
                              ...prev,
                              [slotId]: {
                                ...prev[slotId],
                                minImpressionsPerDay: Number(e.target.value) || 0,
                              },
                            }))
                          }
                          aria-label="Min afișări"
                          className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                        />
                        <input
                          type="number"
                          value={est.maxImpressionsPerDay}
                          onChange={(e) =>
                            setEstimatesDraft((prev) => ({
                              ...prev,
                              [slotId]: {
                                ...prev[slotId],
                                maxImpressionsPerDay: Number(e.target.value) || 0,
                              },
                            }))
                          }
                          aria-label="Max afișări"
                          className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                        />
                        <input
                          type="number"
                          value={est.minClicksPerDay}
                          onChange={(e) =>
                            setEstimatesDraft((prev) => ({
                              ...prev,
                              [slotId]: {
                                ...prev[slotId],
                                minClicksPerDay: Number(e.target.value) || 0,
                              },
                            }))
                          }
                          aria-label="Min clickuri"
                          className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                        />
                        <input
                          type="number"
                          value={est.maxClicksPerDay}
                          onChange={(e) =>
                            setEstimatesDraft((prev) => ({
                              ...prev,
                              [slotId]: {
                                ...prev[slotId],
                                maxClicksPerDay: Number(e.target.value) || 0,
                              },
                            }))
                          }
                          aria-label="Max clickuri"
                          className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                        />
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  disabled={savingEstimates}
                  onClick={() => void saveTrafficEstimates()}
                  className="mt-4 min-h-[44px] rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white"
                >
                  {savingEstimates ? 'Se salvează...' : 'Salvează estimările'}
                </button>
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}
