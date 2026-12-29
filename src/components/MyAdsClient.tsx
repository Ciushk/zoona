'use client';

import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  Loader2,
  MousePointerClick,
  Plus,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AD_SLOTS_META,
  getCampaignStatusLabel,
  type AdCampaign,
  type AdCampaignStatus,
  type AdDailyStat,
  type SingleAdSlotId,
} from '@/lib/ads';
import { auth } from '@/lib/firebase';
import { AdCreativeRenderer } from './AdSlot';
import { useMarketplace } from './MarketplaceProvider';

function getStatusBadgeClasses(status: AdCampaignStatus): string {
  switch (status) {
    case 'active':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300';
    case 'pending_review':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300';
    case 'scheduled':
      return 'bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300';
    case 'rejected':
      return 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300';
    case 'paused':
    case 'expired':
    case 'pending_payment':
    default:
      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  }
}

export default function MyAdsClient() {
  const { currentUser, authResolved, openAuthModal, showToast } = useMarketplace();
  const [days, setDays] = useState<7 | 14 | 30>(30);
  const [loading, setLoading] = useState(true);
  const [campaigns, setCampaigns] = useState<AdCampaign[]>([]);
  const [dailyStats, setDailyStats] = useState<AdDailyStat[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubtitle, setEditSubtitle] = useState('');
  const [editCtaValue, setEditCtaValue] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!auth?.currentUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch(`/api/ads/my-campaigns?days=${days}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        campaigns?: AdCampaign[];
        dailyStats?: AdDailyStat[];
      };
      setCampaigns(Array.isArray(data.campaigns) ? data.campaigns : []);
      setDailyStats(Array.isArray(data.dailyStats) ? data.dailyStats : []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    if (authResolved && currentUser) {
      void loadData();
    } else if (authResolved && !currentUser) {
      setLoading(false);
    }
  }, [authResolved, currentUser, loadData]);

  const totals = useMemo(() => {
    let impressions = 0;
    let clicks = 0;
    let activeCount = 0;
    let totalSpentRon = 0;

    for (const c of campaigns) {
      impressions += c.stats?.impressions || 0;
      clicks += c.stats?.clicks || 0;
      if (c.status === 'active' || c.status === 'scheduled') activeCount += 1;
      totalSpentRon += c.finalTotalRon || 0;
    }

    const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(2) : '0.00';
    return { impressions, clicks, ctr, activeCount, totalSpentRon };
  }, [campaigns]);

  // Aggregate dailyStats by date
  const chartSeries = useMemo(() => {
    const byDate = new Map<string, { date: string; impressions: number; clicks: number }>();
    for (const s of dailyStats) {
      const prev = byDate.get(s.date) || { date: s.date, impressions: 0, clicks: 0 };
      prev.impressions += s.impressions || 0;
      prev.clicks += s.clicks || 0;
      byDate.set(s.date, prev);
    }
    return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [dailyStats]);

  async function handleAction(campaignId: string, action: 'duplicate' | 'extend') {
    if (!auth?.currentUser) return;
    setSavingId(campaignId);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch(`/api/ads/my-campaigns/${campaignId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        showToast(
          action === 'extend'
            ? 'Campania a fost prelungită și trimisă la moderare!'
            : 'Campania a fost duplicată!'
        );
        await loadData();
      }
    } finally {
      setSavingId(null);
    }
  }

  async function handleSaveRejectedCreative(campaignId: string) {
    if (!auth?.currentUser) return;
    setSavingId(campaignId);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch(`/api/ads/my-campaigns/${campaignId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'update_creative',
          title: editTitle,
          subtitle: editSubtitle,
          ctaValue: editCtaValue,
        }),
      });
      if (res.ok) {
        showToast('Modificările au fost trimise spre re-moderare!');
        setEditingId(null);
        await loadData();
      }
    } finally {
      setSavingId(null);
    }
  }

  if (!authResolved) {
    return (
      <main className="mx-auto max-w-[1160px] px-4 py-8">
        <div className="h-40 animate-pulse rounded-3xl bg-[var(--surface-muted)]" />
      </main>
    );
  }

  if (!currentUser) {
    return (
      <main className="mx-auto max-w-[760px] px-4 py-12 text-center">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8">
          <h1 className="font-heading text-xl font-bold text-[var(--text)]">
            Autentifică-te pentru a vedea reclamele tale
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Gestionează campaniile active, statisticile zilnice și facturile proforme.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white"
          >
            Autentificare
          </button>
        </div>
      </main>
    );
  }

  const maxImpr = Math.max(1, ...chartSeries.map((d) => d.impressions));
  const maxClicks = Math.max(1, ...chartSeries.map((d) => d.clicks));

  return (
    <main className="mx-auto max-w-[1160px] px-4 pt-6 pb-[calc(96px+env(safe-area-inset-bottom))] lg:px-6 lg:pb-[104px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-extrabold text-[var(--text)]">
            Reclamele mele
          </h1>
          <p className="text-xs text-[var(--text-muted)] sm:text-sm">
            Performanță zilnică, status moderare și reînnoire rapidă.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-1">
            {([7, 14, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`min-h-[38px] rounded-lg px-3 text-xs font-bold transition ${
                  days === d
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {d} zile
              </button>
            ))}
          </div>
          <Link
            href="/publicitate"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1D4ED8]"
          >
            <Plus className="h-4 w-4" />
            Campanie nouă
          </Link>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)]">
            <Eye className="h-4 w-4 text-blue-600" />
            Afișări totale
          </div>
          <p className="mt-2 font-heading text-2xl font-extrabold text-[var(--text)]">
            {totals.impressions.toLocaleString('ro-RO')}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)]">
            <MousePointerClick className="h-4 w-4 text-emerald-600" />
            Click-uri totale
          </div>
          <p className="mt-2 font-heading text-2xl font-extrabold text-[var(--text)]">
            {totals.clicks.toLocaleString('ro-RO')}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)]">
            <TrendingUp className="h-4 w-4 text-amber-600" />
            CTR mediu
          </div>
          <p className="mt-2 font-heading text-2xl font-extrabold text-[var(--text)]">
            {totals.ctr}%
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)]">
            <CheckCircle2 className="h-4 w-4 text-blue-600" />
            Campanii active
          </div>
          <p className="mt-2 font-heading text-2xl font-extrabold text-[var(--text)]">
            {totals.activeCount}
          </p>
        </div>
      </div>

      {/* Responsive SVG Daily Bar + Line Chart */}
      <section className="mt-5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-heading text-base font-bold text-[var(--text)]">
            <BarChart3 className="h-4 w-4 text-blue-600" />
            Evoluție zilnică ({days} zile)
          </h2>
          <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-blue-500/80" /> Afișări
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-3 bg-emerald-600" /> Click-uri
            </span>
          </div>
        </div>

        {chartSeries.length === 0 ? (
          <p className="py-8 text-center text-xs text-[var(--text-muted)]">
            Nu există încă date zilnice înregistrate pentru perioada selectată.
          </p>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 720 200"
              className="h-48 w-full min-w-[320px]"
              role="img"
              aria-label="Grafic zilnic afișări și click-uri"
            >
              {chartSeries.map((pt, i) => {
                const barW = Math.max(8, Math.floor(640 / Math.max(1, chartSeries.length)) - 6);
                const x = 40 + i * (640 / Math.max(1, chartSeries.length));
                const barH = Math.max(4, Math.round((pt.impressions / maxImpr) * 140));
                const y = 165 - barH;
                return (
                  <g key={pt.date}>
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={barH}
                      rx={4}
                      fill="#2563EB"
                      fillOpacity={0.78}
                    />
                    <text
                      x={x + barW / 2}
                      y={186}
                      textAnchor="middle"
                      fontSize="10"
                      fill="currentColor"
                      opacity={0.6}
                    >
                      {pt.date.slice(5)}
                    </text>
                  </g>
                );
              })}
              {chartSeries.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#15803D"
                  strokeWidth="2.5"
                  points={chartSeries
                    .map((pt, i) => {
                      const barW = Math.max(
                        8,
                        Math.floor(640 / Math.max(1, chartSeries.length)) - 6
                      );
                      const x = 40 + i * (640 / Math.max(1, chartSeries.length)) + barW / 2;
                      const y = 165 - Math.round((pt.clicks / maxClicks) * 130);
                      return `${x},${y}`;
                    })
                    .join(' ')}
                />
              )}
            </svg>
          </div>
        )}
      </section>

      {/* Campaigns List */}
      <section className="mt-5 space-y-3">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
          </div>
        ) : campaigns.length === 0 ? (
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <p className="text-sm font-semibold text-[var(--text)]">
              Nu ai nicio campanie publicitară încă.
            </p>
            <Link
              href="/publicitate"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-[#2563EB] px-5 py-2.5 text-xs font-bold text-white"
            >
              Creează prima campanie
            </Link>
          </div>
        ) : (
          campaigns.map((c) => {
            const slotName = AD_SLOTS_META[c.slot]?.shortName || c.slot;
            const ctr =
              (c.stats?.impressions || 0) > 0
                ? (((c.stats?.clicks || 0) / c.stats.impressions) * 100).toFixed(2)
                : '0.00';

            return (
              <div
                key={c.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${getStatusBadgeClasses(c.status)}`}
                      >
                        {getCampaignStatusLabel(c.status)}
                      </span>
                      <span className="text-xs font-semibold text-[var(--text-muted)]">
                        {slotName} · {c.finalTotal} {c.currency}
                      </span>
                    </div>
                    <h3 className="mt-1.5 font-heading text-base font-bold text-[var(--text)]">
                      {c.title}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      {c.brandName} · {c.durationDays} zile
                      {c.proformaNumber ? ` · Proformă ${c.proformaNumber}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingId === c.id}
                      onClick={() => void handleAction(c.id, 'extend')}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--text)]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Prelungește
                    </button>
                    <button
                      type="button"
                      disabled={savingId === c.id}
                      onClick={() => void handleAction(c.id, 'duplicate')}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--text)]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Duplică
                    </button>
                  </div>
                </div>

                <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-3">
                  {c.displayMode === 'video' && (
                    <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold text-[var(--text-muted)]">
                      <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                        Mod C · Video ({c.videoSource === 'youtube' ? 'YouTube lazy' : 'MP4/WebM R2'})
                      </span>
                    </div>
                  )}
                  <AdCreativeRenderer
                    campaign={c}
                    slot={(c.slot === 'combo' ? 'in_feed' : c.slot) as SingleAdSlotId}
                  />
                </div>

                {c.status === 'rejected' && (
                  <div className="mt-3 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                    <p className="flex items-center gap-1.5 font-bold">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      Motiv respingere: {c.rejectionReason || 'Necesită ajustări'}
                    </p>
                    {editingId === c.id ? (
                      <div className="mt-3 space-y-2.5">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="Titlu"
                          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                        />
                        <input
                          type="text"
                          value={editSubtitle}
                          onChange={(e) => setEditSubtitle(e.target.value)}
                          placeholder="Subtitlu"
                          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                        />
                        <input
                          type="text"
                          value={editCtaValue}
                          onChange={(e) => setEditCtaValue(e.target.value)}
                          placeholder="Destinație CTA"
                          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={savingId === c.id}
                            onClick={() => void handleSaveRejectedCreative(c.id)}
                            className="min-h-[44px] rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white"
                          >
                            Retrimite la moderare
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--text)]"
                          >
                            Anulează
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(c.id);
                          setEditTitle(c.title);
                          setEditSubtitle(c.subtitle || '');
                          setEditCtaValue(c.ctaValue);
                        }}
                        className="mt-2 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Editează creativul
                      </button>
                    )}
                  </div>
                )}

                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--border)] pt-3 text-xs">
                  <div>
                    <span className="text-[var(--text-muted)]">Afișări: </span>
                    <strong className="text-[var(--text)]">
                      {(c.stats?.impressions || 0).toLocaleString('ro-RO')}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)]">Click-uri: </span>
                    <strong className="text-[var(--text)]">
                      {(c.stats?.clicks || 0).toLocaleString('ro-RO')}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)]">CTR: </span>
                    <strong className="text-[var(--text)]">{ctr}%</strong>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>
    </main>
  );
}
