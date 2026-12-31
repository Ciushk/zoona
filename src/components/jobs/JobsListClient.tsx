'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ProductSwitch } from '@/components/ProductSwitch';
import {
  Bell,
  Briefcase,
  Building2,
  Check,
  ExternalLink,
  FileText,
  Heart,
  MapPin,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useMarketplace } from '@/components/MarketplaceProvider';
import {
  JOB_CONTRACT_OPTIONS,
  JOB_DOMAINS,
  JOB_EXPERIENCE_OPTIONS,
  JOB_SCHEDULE_OPTIONS,
  JOB_WORK_MODE_OPTIONS,
  formatBucharestRelative,
  formatJobSalary,
  getCompanyInitials,
  type JobListing,
} from '@/lib/jobs-types';
import {
  createJobAlert,
  fetchSavedJobs,
  toggleSavedJob,
} from '@/lib/jobs-v2-service';

interface JobsListClientProps {
  initialJobs: JobListing[];
  initialQuery: string;
  initialCity: string;
  initialRadius: number;
  initialDomain: string;
}

const RADIUS_OPTIONS = [10, 25, 50, 100];

export function JobsListClient({
  initialJobs,
  initialQuery,
  initialCity,
  initialRadius,
  initialDomain,
}: JobsListClientProps) {
  const { currentUser, selectedCity, openAuthModal } = useMarketplace();
  const [jobs, setJobs] = useState<JobListing[]>(initialJobs);
  const [nearbyJobs, setNearbyJobs] = useState<JobListing[]>([]);
  const [total, setTotal] = useState<number>(initialJobs.length);
  const [loading, setLoading] = useState<boolean>(false);

  const [q, setQ] = useState(initialQuery);
  const [city, setCity] = useState(
    initialCity === 'Toată țara' ? '' : initialCity || (selectedCity && selectedCity !== 'Toată țara' ? selectedCity : '')
  );
  const [radiusKm, setRadiusKm] = useState<number>(initialRadius);
  const [domain, setDomain] = useState(initialDomain);
  const [workMode, setWorkMode] = useState('');
  const [schedule, setSchedule] = useState('');
  const [contractType, setContractType] = useState('');
  const [experience, setExperience] = useState('');
  const [applyMethod, setApplyMethod] = useState('');
  const [salaryMin, setSalaryMin] = useState('');
  const [sort, setSort] = useState<'recent' | 'salary_desc'>('recent');

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [alertFreq, setAlertFreq] = useState<'imediat' | 'zilnic'>('zilnic');
  const [alertSavedToast, setAlertSavedToast] = useState(false);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (domain) n++;
    if (workMode) n++;
    if (schedule) n++;
    if (contractType) n++;
    if (experience) n++;
    if (applyMethod) n++;
    if (salaryMin) n++;
    return n;
  }, [domain, workMode, schedule, contractType, experience, applyMethod, salaryMin]);

  useEffect(() => {
    if (!currentUser?.id) {
      setSavedIds(new Set());
      return;
    }
    fetchSavedJobs(currentUser.id)
      .then((list) => setSavedIds(new Set(list.map((s) => s.jobId))))
      .catch(() => {});
  }, [currentUser?.id]);

  const runSearch = useCallback(
    async (overrides?: {
      q?: string;
      city?: string;
      radiusKm?: number;
      domain?: string;
      workMode?: string;
      schedule?: string;
      contractType?: string;
      experience?: string;
      applyMethod?: string;
      salaryMin?: string;
      sort?: 'recent' | 'salary_desc';
    }) => {
      const params = new URLSearchParams();
      const effQ = overrides?.q !== undefined ? overrides.q : q;
      const effCity = overrides?.city !== undefined ? overrides.city : city;
      const effRadius = overrides?.radiusKm !== undefined ? overrides.radiusKm : radiusKm;
      const effDomain = overrides?.domain !== undefined ? overrides.domain : domain;
      const effWorkMode = overrides?.workMode !== undefined ? overrides.workMode : workMode;
      const effSchedule = overrides?.schedule !== undefined ? overrides.schedule : schedule;
      const effContract = overrides?.contractType !== undefined ? overrides.contractType : contractType;
      const effExp = overrides?.experience !== undefined ? overrides.experience : experience;
      const effApply = overrides?.applyMethod !== undefined ? overrides.applyMethod : applyMethod;
      const effSal = overrides?.salaryMin !== undefined ? overrides.salaryMin : salaryMin;
      const effSort = overrides?.sort !== undefined ? overrides.sort : sort;

      if (effQ.trim()) params.set('q', effQ.trim());
      if (effCity.trim()) params.set('city', effCity.trim());
      if (effRadius) params.set('raza', String(effRadius));
      if (effDomain) params.set('domain', effDomain);
      if (effWorkMode) params.set('workMode', effWorkMode);
      if (effSchedule) params.set('schedule', effSchedule);
      if (effContract) params.set('contractType', effContract);
      if (effExp) params.set('experience', effExp);
      if (effApply) params.set('applyMethod', effApply);
      if (effSal) params.set('salaryMin', effSal);
      params.set('sort', effSort);

      setLoading(true);
      try {
        const res = await fetch('/api/jobs?' + params.toString(), { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          setJobs(Array.isArray(data.jobs) ? data.jobs : []);
          setTotal(Number(data.total || 0));
          setNearbyJobs(Array.isArray(data.nearbyJobs) ? data.nearbyJobs : []);
        }
      } finally {
        setLoading(false);
      }
    },
    [q, city, radiusKm, domain, workMode, schedule, contractType, experience, applyMethod, salaryMin, sort]
  );

  // Sync with URL initial filters if any were set
  useEffect(() => {
    if (initialQuery || initialCity || initialDomain) {
      runSearch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggleSave = async (e: React.MouseEvent, job: JobListing) => {
    e.preventDefault();
    e.stopPropagation();
    if (!currentUser?.id) {
      openAuthModal();
      return;
    }
    const wasSaved = savedIds.has(job.id);
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (wasSaved) next.delete(job.id);
      else next.add(job.id);
      return next;
    });
    try {
      await toggleSavedJob(
        currentUser.id,
        {
          jobId: job.id,
          title: job.title,
          companyName: job.companyName,
          city: job.city,
          salaryText: formatJobSalary(job),
          applyMethod: job.applyMethod,
          schedule: job.schedule,
          workMode: job.workMode,
          savedAt: new Date().toISOString(),
        },
        wasSaved
      );
    } catch {
      // revert
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (wasSaved) next.add(job.id);
        else next.delete(job.id);
        return next;
      });
    }
  };

  const handleCreateAlert = async () => {
    if (!currentUser?.id) {
      openAuthModal();
      return;
    }
    try {
      await createJobAlert({
        uid: currentUser.id,
        query: q.trim() || 'Toate joburile',
        city: city.trim() || 'Toată țara',
        radiusKm,
        domain: domain || undefined,
        frequency: alertFreq,
        active: true,
      });
      setAlertModalOpen(false);
      setAlertSavedToast(true);
      setTimeout(() => setAlertSavedToast(false), 3500);
    } catch {
      // ignore
    }
  };

  const resetFilters = () => {
    setDomain('');
    setWorkMode('');
    setSchedule('');
    setContractType('');
    setExperience('');
    setApplyMethod('');
    setSalaryMin('');
    runSearch({
      domain: '',
      workMode: '',
      schedule: '',
      contractType: '',
      experience: '',
      applyMethod: '',
      salaryMin: '',
    });
  };

  const renderFilterFields = () => (
    <div className="space-y-5">
      <div>
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Domeniu
        </label>
        <select
          value={domain}
          onChange={(e) => {
            setDomain(e.target.value);
            runSearch({ domain: e.target.value });
          }}
          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)] focus:border-[#2563EB] focus:outline-none"
        >
          <option value="">Toate domeniile</option>
          {JOB_DOMAINS.map((d) => (
            <option key={d.slug} value={d.slug}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Mod de lucru
        </label>
        <div className="flex flex-wrap gap-1.5">
          {JOB_WORK_MODE_OPTIONS.map((opt) => {
            const active = workMode === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  const next = active ? '' : opt;
                  setWorkMode(next);
                  runSearch({ workMode: next });
                }}
                className={
                  'min-h-[38px] rounded-full border px-3 text-xs font-semibold transition ' +
                  (active
                    ? 'border-[#2563EB] bg-[#2563EB] text-white'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-muted)]')
                }
              >
                {opt}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Program
        </label>
        <div className="flex flex-wrap gap-1.5">
          {JOB_SCHEDULE_OPTIONS.map((opt) => {
            const active = schedule === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  const next = active ? '' : opt;
                  setSchedule(next);
                  runSearch({ schedule: next });
                }}
                className={
                  'min-h-[38px] rounded-full border px-3 text-xs font-semibold transition ' +
                  (active
                    ? 'border-[#2563EB] bg-[#2563EB] text-white'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-muted)]')
                }
              >
                {opt}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Contract
        </label>
        <select
          value={contractType}
          onChange={(e) => {
            setContractType(e.target.value);
            runSearch({ contractType: e.target.value });
          }}
          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)] focus:border-[#2563EB] focus:outline-none"
        >
          <option value="">Orice tip de contract</option>
          {JOB_CONTRACT_OPTIONS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Experiență
        </label>
        <select
          value={experience}
          onChange={(e) => {
            setExperience(e.target.value);
            runSearch({ experience: e.target.value });
          }}
          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)] focus:border-[#2563EB] focus:outline-none"
        >
          <option value="">Orice nivel</option>
          {JOB_EXPERIENCE_OPTIONS.map((ex) => (
            <option key={ex} value={ex}>
              {ex}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Salariu minim (lei)
        </label>
        <input
          type="number"
          inputMode="numeric"
          placeholder="ex. 4000"
          value={salaryMin}
          onChange={(e) => setSalaryMin(e.target.value)}
          onBlur={() => runSearch()}
          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)] focus:border-[#2563EB] focus:outline-none"
        />
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Cum aplici
        </label>
        <div className="flex flex-wrap gap-1.5">
          {[
            { v: '', label: 'Toate' },
            { v: 'zoona', label: 'Prin Zoona' },
            { v: 'external', label: 'Site-ul firmei' },
          ].map((o) => (
            <button
              key={o.label}
              type="button"
              onClick={() => {
                setApplyMethod(o.v);
                runSearch({ applyMethod: o.v });
              }}
              className={
                'min-h-[38px] rounded-full border px-3 text-xs font-semibold transition ' +
                (applyMethod === o.v
                  ? 'border-[#2563EB] bg-[#2563EB] text-white'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-muted)]')
              }
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {activeFilterCount > 0 && (
        <button
          type="button"
          onClick={resetFilters}
          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] text-sm font-semibold text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
        >
          Resetează filtrele ({activeFilterCount})
        </button>
      )}
    </div>
  );

  const renderJobRow = (job: JobListing) => {
    const saved = savedIds.has(job.id);
    const salaryText = formatJobSalary(job);
    return (
      <Link
        key={job.id}
        href={'/joburi/' + job.id}
        className="group flex items-start gap-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 transition hover:bg-[var(--surface-muted)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
      >
        {/* Logo / Initials 48px */}
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--border)] bg-[#EFF6FF] text-sm font-extrabold text-[#1D4ED8] dark:bg-[#1E3A8A]/40 dark:text-[#93C5FD]">
          {job.companyLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={job.companyLogo} alt={job.companyName} className="h-full w-full object-cover" />
          ) : (
            <span>{getCompanyInitials(job.companyName)}</span>
          )}
        </div>

        {/* Main Info */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-[17px] font-bold leading-snug text-[var(--text)] group-hover:text-[#2563EB] dark:group-hover:text-[#60A5FA]">
              {job.title}
            </h2>
            <button
              type="button"
              onClick={(e) => handleToggleSave(e, job)}
              aria-label={saved ? 'Elimină jobul de la salvate' : 'Salvează jobul'}
              aria-pressed={saved}
              className={
                '-mr-1.5 -mt-1.5 flex h-11 min-h-[44px] w-11 min-w-[44px] shrink-0 items-center justify-center rounded-full transition active:scale-95 ' +
                (saved
                  ? 'text-[#DC2626] dark:text-[#FCA5A5]'
                  : 'text-[var(--text-subtle)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]')
              }
            >
              <Heart className={'h-5 w-5 ' + (saved ? 'fill-current' : '')} />
            </button>
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--text)]">
              {job.companyName}
              {job.companyVerifiedCui && (
                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-[#2563EB] dark:text-[#60A5FA]"
                  aria-label="Firmă verificată CUI"
                />
              )}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              {job.city || 'România'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatBucharestRelative(job.publishedAt)}</span>
          </div>

          {/* Tags */}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-xs font-semibold text-[#047857] dark:bg-[#064E3B]/40 dark:text-[#6EE7B7]">
              {salaryText}
            </span>
            {job.schedule && (
              <span className="inline-flex items-center rounded-lg bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--text-muted)]">
                {job.schedule}
              </span>
            )}
            {job.workMode && (
              <span className="inline-flex items-center rounded-lg bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--text-muted)]">
                {job.workMode}
              </span>
            )}
            {job.applyMethod === 'external' ? (
              <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--text-muted)]">
                Site-ul firmei <ExternalLink className="h-3 w-3" />
              </span>
            ) : (
              <span className="inline-flex items-center rounded-lg bg-[#F5F3FF] px-2.5 py-1 text-xs font-semibold text-[#6D28D9] dark:bg-[#2E1065] dark:text-[#C4B5FD]">
                Aplici prin Zoona
              </span>
            )}
          </div>
        </div>
      </Link>
    );
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 pb-10 pt-3 sm:px-6 lg:pt-6">
      {/* Toast alertă salvată */}
      {alertSavedToast && (
        <div
          role="status"
          className="fixed left-1/2 top-16 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white shadow-lg dark:bg-[#F8FAFC] dark:text-[#0B1120]"
        >
          <Check className="h-4 w-4 text-emerald-400 dark:text-emerald-700" />
          <span>Alerta a fost salvată în Contul tău de job.</span>
        </div>
      )}

      {/* Title & Search Bar */}
      <div className="product-switch-container mb-5">
      <div className="product-switch-jobs-layout">
        <div className="jobs-switch-title flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-heading text-[26px] font-extrabold leading-tight tracking-tight text-[var(--text)] lg:text-[32px]">
              Locuri de muncă{city ? ' în ' + city : ''}
            </h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              {total === 0
                ? 'Firme verificate CUI · aplicare rapidă cu CV-ul din profil'
                : total === 1
                ? '1 job activ de la firme verificate CUI'
                : total + ' joburi active de la firme verificate CUI'}
            </p>
          </div>

          <div className="hidden items-center gap-2 lg:flex">
            <Link
              href="/cont/cv"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-muted)]"
            >
              <FileText className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" />
              <span>CV-ul meu</span>
            </Link>
            <Link
              href="/joburi/publica"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2563EB] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8]"
            >
              <Briefcase className="h-4 w-4" />
              <span>Publică un job gratuit</span>
            </Link>
          </div>
        </div>

        {/* Full-width glass search + filter button */}
        <div className="product-switch-row product-switch-jobs-row">
        <div className="product-switch-search jobs-switch-search">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch();
          }}
          className="jobs-search-form flex items-center gap-2"
        >
          <div className="jobs-search-field flex min-h-[48px] flex-1 items-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/90 px-3.5 shadow-xs backdrop-blur-md focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/20">
            <Search className="h-5 w-5 shrink-0 text-[var(--text-muted)]" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Ce job cauți? ex. electrician, șofer"
              aria-label="Ce job cauți?"
              className="h-11 w-full bg-transparent text-base text-[var(--text)] placeholder:text-[var(--text-subtle)] focus:outline-none"
            />
            {q && (
              <button
                type="button"
                onClick={() => {
                  setQ('');
                  runSearch({ q: '' });
                }}
                aria-label="Șterge căutarea"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            aria-label="Filtre joburi"
            className="relative flex h-12 min-h-[44px] min-w-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-muted)] lg:hidden"
          >
            <SlidersHorizontal className="h-5 w-5" />
            {activeFilterCount > 0 && (
              <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#2563EB] px-1 text-[11px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>

          <button
            type="submit"
            className="jobs-search-submit hidden h-12 min-h-[44px] shrink-0 items-center justify-center rounded-full bg-[#2563EB] px-6 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] sm:inline-flex"
          >
            Caută
          </button>
        </form>
        </div>
        <ProductSwitch active="jobs" city={city || 'Toată țara'} radius={radiusKm} />
        </div>
      </div>
      </div>

      <div className="mb-5">
        {/* Chips row: Localitate, Rază km, Alertă + Sort */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3">
            <MapPin className="h-4 w-4 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              onBlur={() => runSearch()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  runSearch();
                }
              }}
              placeholder="Toată țara"
              aria-label="Localitate"
              className="w-[115px] bg-transparent text-sm font-semibold text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none sm:w-[140px]"
            />
            {city && (
              <button
                type="button"
                onClick={() => {
                  setCity('');
                  runSearch({ city: '' });
                }}
                aria-label="Șterge localitatea"
                className="text-[var(--text-subtle)] hover:text-[var(--text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Rază în kilometri"
            value={radiusKm}
            onChange={(e) => {
              const nextR = Number(e.target.value);
              setRadiusKm(nextR);
              runSearch({ radiusKm: nextR });
            }}
            className="min-h-[40px] rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text)] focus:border-[#2563EB] focus:outline-none"
          >
            {Array.from(new Set([...RADIUS_OPTIONS, ...(radiusKm >= 0 ? [radiusKm] : [])])).sort((a, b) => a - b).map((r) => (
              <option key={r} value={r}>
                + {r} km
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setAlertModalOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#2563EB]/30 bg-[#EFF6FF] px-3.5 text-sm font-semibold text-[#2563EB] transition hover:bg-[#DBEAFE] dark:border-[#60A5FA]/30 dark:bg-[#1E3A8A]/35 dark:text-[#60A5FA]"
          >
            <Bell className="h-4 w-4" />
            <span>Alertă</span>
          </button>

          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSort('recent');
                runSearch({ sort: 'recent' });
              }}
              className={
                'min-h-[38px] rounded-full px-3 text-xs font-semibold transition ' +
                (sort === 'recent'
                  ? 'bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                  : 'bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)]')
              }
            >
              Cele mai noi
            </button>
            <button
              type="button"
              onClick={() => {
                setSort('salary_desc');
                runSearch({ sort: 'salary_desc' });
              }}
              className={
                'min-h-[38px] rounded-full px-3 text-xs font-semibold transition ' +
                (sort === 'salary_desc'
                  ? 'bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                  : 'bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)]')
              }
            >
              Salariu mare
            </button>
          </div>
        </div>
      </div>

      {/* Desktop 3-column layout: Left filters (280px) | Center list | Right column */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_minmax(0,1fr)_300px]">
        {/* Left Filters (Desktop) */}
        <aside className="hidden lg:block">
          <div className="sticky top-20 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-heading text-base font-bold text-[var(--text)]">Filtre</h2>
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 text-xs font-bold text-[#2563EB] dark:bg-[#1E3A8A]/40 dark:text-[#60A5FA]">
                  {activeFilterCount}
                </span>
              )}
            </div>
            {renderFilterFields()}
          </div>
        </aside>

        {/* Center List */}
        <main className="min-w-0">
          {loading ? (
            <div className="space-y-3" aria-busy="true" aria-label="Se încarcă joburile">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-32 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
                />
              ))}
            </div>
          ) : jobs.length > 0 ? (
            <div className="space-y-3">{jobs.map(renderJobRow)}</div>
          ) : (
            /* Empty state with alert, expand radius 50km, nearby jobs, employer banner */
            <div className="space-y-4">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center sm:p-8">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB] dark:bg-[#1E3A8A]/40 dark:text-[#60A5FA]">
                  <Briefcase className="h-7 w-7" />
                </div>
                <h2 className="mt-4 font-heading text-xl font-extrabold text-[var(--text)]">
                  Încă nu sunt joburi{city ? ' în ' + city : ' pentru această căutare'}
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-muted)]">
                  Primești alertă imediat ce o firmă verificată CUI publică un post potrivit pentru
                  tine.
                </p>

                <div className="mt-5 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setAlertModalOpen(true)}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] sm:w-auto"
                  >
                    <Bell className="h-4 w-4" />
                    <span>Anunță-mă când apar joburi</span>
                  </button>
                  {radiusKm < 50 && (
                    <button
                      type="button"
                      onClick={() => {
                        setRadiusKm(50);
                        runSearch({ radiusKm: 50 });
                      }}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-muted)] sm:w-auto"
                    >
                      Mărește raza la 50 km
                    </button>
                  )}
                  {(city || q || activeFilterCount > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setQ('');
                        setCity('');
                        resetFilters();
                        runSearch({
                          q: '',
                          city: '',
                          domain: '',
                          workMode: '',
                          schedule: '',
                          contractType: '',
                          experience: '',
                          applyMethod: '',
                          salaryMin: '',
                        });
                      }}
                      className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[var(--border)] px-4 text-sm font-semibold text-[var(--text-muted)] hover:bg-[var(--surface-muted)] sm:w-auto"
                    >
                      Vezi toată țara
                    </button>
                  )}
                </div>
              </div>

              {nearbyJobs.length > 0 && (
                <section>
                  <h3 className="mb-2.5 font-heading text-base font-bold text-[var(--text)]">
                    Joburi din apropiere și din țară
                  </h3>
                  <div className="space-y-3">{nearbyJobs.map(renderJobRow)}</div>
                </section>
              )}

              {/* Employer Banner */}
              <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#2563EB]/25 bg-[#EFF6FF] p-5 sm:flex-row sm:items-center dark:border-[#60A5FA]/25 dark:bg-[#1E3A8A]/25">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-heading text-base font-bold text-[var(--text)]">
                      Ești angajator? Publică un job gratuit
                    </h3>
                    <p className="mt-0.5 text-sm text-[var(--text-muted)]">
                      Verificare CUI o singură dată · 30 de zile gratuit · aplicări ordonate în Mesaje.
                    </p>
                  </div>
                </div>
                <Link
                  href="/joburi/publica"
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-[#C2410C] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#9A3412] dark:bg-[#FB923C] dark:text-[#0B1120] dark:hover:bg-[#FDBA74]"
                >
                  Publică job gratuit
                </Link>
              </div>
            </div>
          )}
        </main>

        {/* Right Column (Desktop): Alerts & Employer CTA */}
        <aside className="hidden space-y-4 lg:block">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB] dark:bg-[#1E3A8A]/40 dark:text-[#60A5FA]">
                <Bell className="h-5 w-5" />
              </span>
              <h2 className="font-heading text-base font-bold text-[var(--text)]">
                Alerte de joburi
              </h2>
            </div>
            <p className="mt-2.5 text-sm text-[var(--text-muted)]">
              Salvează căutarea curentă și vezi imediat joburile noi din zona ta.
            </p>
            <button
              type="button"
              onClick={() => setAlertModalOpen(true)}
              className="mt-4 min-h-[44px] w-full rounded-xl bg-[#2563EB] px-4 text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
            >
              Creează alertă
            </button>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF7ED] text-[#C2410C] dark:bg-[#7C2D12]/40 dark:text-[#FB923C]">
                <Building2 className="h-5 w-5" />
              </span>
              <h2 className="font-heading text-base font-bold text-[var(--text)]">
                Pentru angajatori
              </h2>
            </div>
            <p className="mt-2.5 text-sm text-[var(--text-muted)]">
              Publică posturi în 4 pași simpli și primește aplicările grupate pe job în Mesaje.
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <Link
                href="/joburi/publica"
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#C2410C] px-4 text-sm font-bold text-white transition hover:bg-[#9A3412] dark:bg-[#FB923C] dark:text-[#0B1120]"
              >
                + Publică job gratuit
              </Link>
              <Link
                href="/joburi/angajator"
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[var(--border)] px-4 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-muted)]"
              >
                Panou angajator
              </Link>
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Filters Bottom Sheet */}
      {filtersOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filtre joburi"
          onClick={() => setFiltersOpen(false)}
          className="fixed inset-0 z-[95] flex items-end bg-black/55 backdrop-blur-xs lg:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88dvh] w-full flex-col rounded-t-[22px] border-t border-[var(--border)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom,0px)] shadow-2xl"
          >
            <div className="mx-auto mt-2.5 h-1 w-9 rounded-full bg-[var(--border)]" />
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
              <h2 className="font-heading text-base font-extrabold text-[var(--text)]">
                Filtre joburi
              </h2>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                aria-label="Închide filtrele"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">{renderFilterFields()}</div>
            <div className="border-t border-[var(--border)] p-4">
              <button
                type="button"
                onClick={() => {
                  setFiltersOpen(false);
                  runSearch();
                }}
                className="min-h-[48px] w-full rounded-xl bg-[#2563EB] text-sm font-bold text-white"
              >
                Arată rezultatele ({total})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Alert Modal */}
      {alertModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Creează alertă de joburi"
          onClick={() => setAlertModalOpen(false)}
          className="fixed inset-0 z-[95] flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[22px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-extrabold text-[var(--text)]">
                Alertă de joburi noi
              </h2>
              <button
                type="button"
                onClick={() => setAlertModalOpen(false)}
                aria-label="Închide"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Salvăm alerta pentru <strong>{q.trim() || 'Toate joburile'}</strong> în{' '}
              <strong>{city.trim() || 'Toată țara'}</strong> (+{radiusKm} km).
            </p>
            <div className="mt-4">
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Frecvență
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(['imediat', 'zilnic'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setAlertFreq(f)}
                    className={
                      'min-h-[44px] rounded-xl border text-sm font-semibold capitalize transition ' +
                      (alertFreq === f
                        ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB] dark:bg-[#1E3A8A]/40 dark:text-[#60A5FA]'
                        : 'border-[var(--border)] text-[var(--text)]')
                    }
                  >
                    {f === 'imediat' ? 'Imediat' : 'Zilnic'}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCreateAlert}
              className="mt-5 min-h-[48px] w-full rounded-xl bg-[#2563EB] text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
            >
              Salvează alerta
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
