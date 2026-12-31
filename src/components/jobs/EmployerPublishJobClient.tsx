'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Home,
  Loader2,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { useMarketplace } from '@/components/MarketplaceProvider';
import { JOBS_RETENTION_CONFIG } from '@/lib/jobs-retention-config';
import {
  JOB_ACCOMMODATION_OPTIONS,
  JOB_BENEFIT_OPTIONS,
  JOB_CONTRACT_OPTIONS,
  JOB_DOMAINS,
  JOB_DRIVING_OPTIONS,
  JOB_EDUCATION_OPTIONS,
  JOB_EXPERIENCE_OPTIONS,
  JOB_LANGUAGE_OPTIONS,
  JOB_SCHEDULE_OPTIONS,
  JOB_WORK_MODE_OPTIONS,
  formatJobSalary,
  slugifyJobTitle,
  type JobApplyMethod,
  type JobListing,
  type SalaryMode,
} from '@/lib/jobs-types';
import {
  fetchCompanyJobs,
  fetchJobById,
  fetchJobCompany,
  saveJobCompany,
  saveJobListing,
} from '@/lib/jobs-v2-service';

const STEP_LABELS = [
  'Ce post oferi?',
  'Detalii și condiții',
  'Descriere',
  'Cum primesc aplicările?',
] as const;

interface DraftJobForm {
  id: string;
  title: string;
  domain: string;
  city: string;
  county: string;
  companyName: string;
  positionsCount: number;
  salaryMode: SalaryMode;
  salaryMin: string;
  salaryMax: string;
  currency: 'RON' | 'EUR';
  salaryType: 'Net' | 'Brut';
  schedule: string;
  workMode: string;
  contractType: string;
  experience: string;
  education: string;
  startDate: string;
  accommodationTransport: string;
  aboutRole: string;
  responsibilities: string;
  requirements: string;
  benefits: string[];
  drivingLicenses: string[];
  languages: string[];
  applyMethod: JobApplyMethod;
  externalUrl: string;
}

function createInitialDraft(companyName?: string): DraftJobForm {
  return {
    id: 'job_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    title: '',
    domain: 'meseriasi-constructori',
    city: '',
    county: '',
    companyName: companyName || '',
    positionsCount: 1,
    salaryMode: 'range',
    salaryMin: '',
    salaryMax: '',
    currency: 'RON',
    salaryType: 'Net',
    schedule: 'Full-time',
    workMode: 'La sediu / Teren',
    contractType: 'Nedeterminat',
    experience: 'Entry < 2 ani',
    education: 'Calificat / Liceu',
    startDate: '',
    accommodationTransport: 'Nu',
    aboutRole: '',
    responsibilities: '',
    requirements: '',
    benefits: [],
    drivingLicenses: [],
    languages: [],
    applyMethod: 'zoona',
    externalUrl: '',
  };
}

export function EmployerPublishJobClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromPublica = searchParams.get('from') === 'publica';
  const editJobId = searchParams.get('edit') || '';

  const { currentUser, openAuthModal } = useMarketplace();
  const [step, setStep] = useState<number>(1);
  const [form, setForm] = useState<DraftJobForm>(() => createInitialDraft());
  const [previousJobs, setPreviousJobs] = useState<JobListing[]>([]);
  const [cuiInput, setCuiInput] = useState('');
  const [cuiChecking, setCuiChecking] = useState(false);
  const [cuiResult, setCuiResult] = useState<{ name?: string; cui?: string; error?: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [publishedJob, setPublishedJob] = useState<JobListing | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  const isVerifiedEmployer = Boolean(
    currentUser?.accountType === 'business' &&
      currentUser?.businessProfile?.verificationStatus === 'verified'
  );
  const isAdmin = currentUser?.role === 'admin';
  const canPublishLive = isVerifiedEmployer || isAdmin;

  // Load company info, previous jobs (for duplicate), or existing job for edit
  useEffect(() => {
    if (!currentUser?.id) return;
    let alive = true;
    Promise.all([
      fetchJobCompany(currentUser.id),
      fetchCompanyJobs(currentUser.id),
      editJobId ? fetchJobById(editJobId) : Promise.resolve(null),
    ])
      .then(([company, jobsList, editing]) => {
        if (!alive) return;
        setPreviousJobs(jobsList);
        const defaultName =
          company?.name || currentUser.businessProfile?.companyName || currentUser.name || '';

        if (editing && editing.ownerUid === currentUser.id) {
          setForm({
            id: editing.id,
            title: editing.title,
            domain: editing.domain,
            city: editing.city,
            county: editing.county,
            companyName: editing.companyName || defaultName,
            positionsCount: editing.positionsCount || 1,
            salaryMode: editing.salaryMode,
            salaryMin: editing.salaryMin ? String(editing.salaryMin) : '',
            salaryMax: editing.salaryMax ? String(editing.salaryMax) : '',
            currency: editing.currency,
            salaryType: editing.salaryType,
            schedule: editing.schedule,
            workMode: editing.workMode,
            contractType: editing.contractType,
            experience: editing.experience,
            education: editing.education,
            startDate: editing.startDate || '',
            accommodationTransport: editing.accommodationTransport || 'Nu',
            aboutRole: editing.description?.aboutRole || '',
            responsibilities: editing.description?.responsibilities || '',
            requirements: editing.description?.requirements || '',
            benefits: editing.benefits || [],
            drivingLicenses: editing.drivingLicenses || [],
            languages: editing.languages || [],
            applyMethod: editing.applyMethod,
            externalUrl: editing.externalUrl || '',
          });
          return;
        }

        // Restore localStorage draft
        try {
          const raw = localStorage.getItem('zoona_job_draft_' + currentUser.id);
          if (raw) {
            const parsed = JSON.parse(raw) as Partial<DraftJobForm>;
            setForm((prev) => ({
              ...prev,
              ...parsed,
              companyName: parsed.companyName || defaultName,
            }));
            return;
          }
        } catch {
          // ignore
        }
        setForm((prev) => ({ ...prev, companyName: prev.companyName || defaultName }));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [currentUser?.id, currentUser?.businessProfile?.companyName, currentUser?.name, editJobId]);

  const buildJobPayload = (status: JobListing['status']): JobListing => {
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(
      Date.now() + JOBS_RETENTION_CONFIG.JOB_FREE_DURATION_DAYS * 24 * 60 * 60 * 1000
    ).toISOString();
    const minVal = Number(form.salaryMin) || null;
    const maxVal = Number(form.salaryMax) || null;
    return {
      id: form.id,
      slug: slugifyJobTitle(form.title || 'job'),
      companyId: currentUser!.id,
      ownerUid: currentUser!.id,
      companyName:
        form.companyName.trim() ||
        currentUser?.businessProfile?.companyName ||
        currentUser?.name ||
        'Firmă verificată',
      companyLogo: null,
      companyVerifiedCui: isVerifiedEmployer,
      companyCui: currentUser?.businessProfile?.cui || '',
      title: form.title.trim(),
      domain: form.domain,
      city: form.city.trim(),
      county: form.county.trim(),
      salaryMode: form.salaryMode,
      salaryMin: form.salaryMode === 'fixed' || form.salaryMode === 'range' ? minVal : null,
      salaryMax: form.salaryMode === 'range' ? maxVal : null,
      currency: form.currency,
      salaryType: form.salaryType,
      schedule: form.schedule,
      workMode: form.workMode,
      contractType: form.contractType,
      experience: form.experience,
      education: form.education,
      startDate: form.startDate.trim(),
      accommodationTransport: form.accommodationTransport,
      description: {
        aboutRole: form.aboutRole.trim(),
        responsibilities: form.responsibilities.trim(),
        requirements: form.requirements.trim(),
      },
      benefits: form.benefits,
      drivingLicenses: form.drivingLicenses,
      languages: form.languages,
      positionsCount: Math.max(1, Number(form.positionsCount) || 1),
      applyMethod: form.applyMethod,
      externalUrl:
        form.applyMethod === 'external' || form.applyMethod === 'both'
          ? form.externalUrl.trim() || null
          : null,
      status,
      publishedAt: nowIso,
      expiresAt,
      closedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      applicationsCount: 0,
      externalClicksCount: 0,
      viewsCount: 0,
    };
  };

  // Autosave draft on step change
  const autosaveDraft = async () => {
    if (!currentUser?.id || !form.title.trim() || publishedJob) return;
    setAutosaveStatus('saving');
    try {
      localStorage.setItem('zoona_job_draft_' + currentUser.id, JSON.stringify(form));
    } catch {
      // ignore
    }
    try {
      await saveJobListing(buildJobPayload('draft'));
      setAutosaveStatus('saved');
      setTimeout(() => setAutosaveStatus('idle'), 2000);
    } catch {
      setAutosaveStatus('idle');
    }
  };

  const handleDuplicateJob = (jobId: string) => {
    const src = previousJobs.find((j) => j.id === jobId);
    if (!src) return;
    setForm({
      id: 'job_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      title: src.title,
      domain: src.domain,
      city: src.city,
      county: src.county,
      companyName: src.companyName,
      positionsCount: src.positionsCount || 1,
      salaryMode: src.salaryMode,
      salaryMin: src.salaryMin ? String(src.salaryMin) : '',
      salaryMax: src.salaryMax ? String(src.salaryMax) : '',
      currency: src.currency,
      salaryType: src.salaryType,
      schedule: src.schedule,
      workMode: src.workMode,
      contractType: src.contractType,
      experience: src.experience,
      education: src.education,
      startDate: src.startDate || '',
      accommodationTransport: src.accommodationTransport || 'Nu',
      aboutRole: src.description?.aboutRole || '',
      responsibilities: src.description?.responsibilities || '',
      requirements: src.description?.requirements || '',
      benefits: src.benefits || [],
      drivingLicenses: src.drivingLicenses || [],
      languages: src.languages || [],
      applyMethod: src.applyMethod,
      externalUrl: src.externalUrl || '',
    });
  };

  const handleCuiLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cuiInput.trim()) return;
    setCuiChecking(true);
    setCuiResult(null);
    try {
      const res = await fetch('/api/company/lookup-cui', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cui: cuiInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCuiResult({ error: data.error || 'Nu am găsit CUI-ul la ANAF.' });
      } else {
        setCuiResult({ name: data.companyName || data.name, cui: data.cui });
      }
    } catch {
      setCuiResult({ error: 'Eroare de conexiune la verificarea ANAF.' });
    } finally {
      setCuiChecking(false);
    }
  };

  const validateStep = (s: number): string => {
    if (s === 1) {
      if (form.title.trim().length < 3) return 'Introdu titlul postului (minim 3 caractere).';
      if (!form.city.trim()) return 'Introdu localitatea unde se desfășoară jobul.';
    }
    if (s === 3) {
      if (form.aboutRole.trim().length < 15) return 'Scrie o scurtă descriere despre rol (minim 15 caractere).';
    }
    if (s === 4) {
      if (form.applyMethod === 'external' || form.applyMethod === 'both') {
        if (!form.externalUrl.trim().startsWith('http://') && !form.externalUrl.trim().startsWith('https://')) {
          return 'Introdu un link valid (cu https://) către pagina de aplicare a firmei.';
        }
      }
    }
    return '';
  };

  const handleNext = async () => {
    const err = validateStep(step);
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg('');
    await autosaveDraft();
    if (step < 4) {
      setStep(step + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      await handlePublish();
    }
  };

  const handlePublish = async () => {
    if (!currentUser?.id || publishing) return;
    const err = validateStep(4);
    if (err) {
      setErrorMsg(err);
      return;
    }
    setPublishing(true);
    setErrorMsg('');
    try {
      const payload = buildJobPayload('active');
      await saveJobListing(payload);
      // Upsert job_companies record
      await saveJobCompany({
        id: currentUser.id,
        ownerUid: currentUser.id,
        name: payload.companyName,
        cui: currentUser.businessProfile?.cui || '',
        verifiedCui: isVerifiedEmployer,
        city: payload.city,
        county: payload.county,
        createdAt: payload.createdAt,
        updatedAt: payload.updatedAt,
      }).catch(() => {});
      try {
        localStorage.removeItem('zoona_job_draft_' + currentUser.id);
      } catch {
        // ignore
      }
      setPublishedJob(payload);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Nu am putut publica jobul.');
    } finally {
      setPublishing(false);
    }
  };

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 text-center">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <Building2 className="mx-auto h-10 w-10 text-[#2563EB]" />
          <h1 className="mt-3 font-heading text-2xl font-extrabold text-[var(--text)]">
            Publică un job gratuit
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Conectează-te cu contul de firmă verificat CUI pentru a publica joburi pe Zoona.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="mt-5 min-h-[48px] w-full rounded-xl bg-[#2563EB] px-5 text-sm font-bold text-white"
          >
            Conectează-te
          </button>
        </div>
      </div>
    );
  }

  // CUI Verification Gate (reusing /api/company/lookup-cui & businessProfile)
  if (!canPublishLive) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10">
        <Link
          href="/joburi"
          className="mb-4 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--text-muted)] hover:text-[var(--text)]"
        >
          <ArrowLeft className="h-4 w-4" /> Înapoi la /joburi
        </Link>

        {fromPublica && (
          <div className="mb-4 rounded-2xl border border-[#2563EB]/30 bg-[#EFF6FF] px-4 py-3 text-sm font-medium text-[#1E3A8A] dark:bg-[#1E3A8A]/35 dark:text-[#DBEAFE]">
            Joburile au acum secțiunea lor dedicată pe Zoona Joburi.
          </div>
        )}

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-bold text-[#2563EB] dark:bg-[#1E3A8A]/40 dark:text-[#60A5FA]">
            <ShieldCheck className="h-4 w-4" /> Verificare CUI o singură dată
          </div>
          <h1 className="mt-3 font-heading text-2xl font-extrabold text-[var(--text)]">
            Verifică firma înainte să publici joburi
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Pe Zoona Joburi pot publica locuri de muncă doar firmele cu CUI verificat la ANAF, ca
            candidații să aplice în siguranță.
          </p>

          <form onSubmit={handleCuiLookup} className="mt-5 flex gap-2">
            <input
              type="text"
              value={cuiInput}
              onChange={(e) => setCuiInput(e.target.value)}
              placeholder="Introdu CUI-ul firmei (ex. 54870881)"
              className="min-h-[48px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-base text-[var(--text)]"
            />
            <button
              type="submit"
              disabled={cuiChecking}
              className="min-h-[48px] shrink-0 rounded-xl bg-[#2563EB] px-4 text-sm font-bold text-white disabled:opacity-60"
            >
              {cuiChecking ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Verifică'}
            </button>
          </form>

          {cuiResult?.error && (
            <p className="mt-3 text-sm font-medium text-rose-600">{cuiResult.error}</p>
          )}
          {cuiResult?.name && (
            <div className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm dark:border-emerald-800 dark:bg-emerald-950/40">
              <p className="font-bold text-emerald-900 dark:text-emerald-200">{cuiResult.name}</p>
              <p className="mt-0.5 text-xs text-emerald-800 dark:text-emerald-300">
                CUI {cuiResult.cui} confirmat la ANAF. Activează profilul de firmă în Contul meu pentru
                a debloca publicarea de joburi.
              </p>
            </div>
          )}

          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <Link
              href="/cont?tab=profil"
              className="flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-[#2563EB] px-4 text-sm font-bold text-white"
            >
              Activează contul de firmă în Cont
            </Link>
            <Link
              href="/angajatori"
              className="flex min-h-[48px] items-center justify-center rounded-xl border border-[var(--border)] px-4 text-sm font-semibold text-[var(--text)]"
            >
              Detalii angajatori
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Success screen: Job publicat
  if (publishedJob) {
    const jobUrl =
      typeof window !== 'undefined'
        ? window.location.origin + '/joburi/' + publishedJob.id
        : 'https://zoona.ro/joburi/' + publishedJob.id;

    return (
      <div className="mx-auto max-w-lg px-4 py-12 text-center">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h1 className="mt-4 font-heading text-2xl font-extrabold text-[var(--text)]">
            Job publicat!
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            <strong>{publishedJob.title}</strong> este acum activ pe Zoona Joburi timp de 30 de zile
            gratuit. Vei primi aplicările grupate pe acest job în Mesaje.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <Link
              href={'/joburi/' + publishedJob.id}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-sm font-bold text-white"
            >
              <Briefcase className="h-4 w-4" /> Vezi jobul
            </Link>
            <button
              type="button"
              onClick={async () => {
                if (navigator.share) {
                  await navigator.share({ title: publishedJob.title, url: jobUrl }).catch(() => {});
                } else {
                  await navigator.clipboard?.writeText(jobUrl).catch(() => {});
                  setCopiedShare(true);
                  setTimeout(() => setCopiedShare(false), 2500);
                }
              }}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold text-[var(--text)]"
            >
              {copiedShare ? <Check className="h-4 w-4 text-emerald-600" /> : <Share2 className="h-4 w-4" />}
              <span>{copiedShare ? 'Link copiat!' : 'Distribuie'}</span>
            </button>
            <Link
              href="/joburi/angajator"
              className="mt-1 text-sm font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
            >
              Mergi la panoul angajator →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const toggleChip = (list: string[], value: string): string[] =>
    list.includes(value) ? list.filter((x) => x !== value) : [...list, value];

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-32 pt-5 sm:px-6">
      {/* Top minimal bar */}
      <div className="mb-4 flex items-center justify-between gap-2">
        <Link
          href="/joburi/angajator"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--text-muted)] hover:text-[var(--text)]"
        >
          <ArrowLeft className="h-4 w-4" /> Panou angajator
        </Link>
        <span className="text-xs font-semibold text-[var(--text-muted)]">
          {autosaveStatus === 'saving'
            ? 'Se salvează ciorna...'
            : autosaveStatus === 'saved'
            ? 'Ciornă salvată ✓'
            : 'Ciorna se salvează automat'}
        </span>
      </div>

      {fromPublica && (
        <div className="mb-4 rounded-2xl border border-[#2563EB]/30 bg-[#EFF6FF] px-4 py-3 text-sm font-medium text-[#1E3A8A] dark:bg-[#1E3A8A]/35 dark:text-[#DBEAFE]">
          Joburile au acum secțiunea lor. Publici în 4 pași dedicați pentru recrutare.
        </div>
      )}

      {/* Progress indicator */}
      <div className="mb-5">
        <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
          Pasul {step} din 4
        </p>
        <h1 className="mt-1 font-heading text-2xl font-extrabold text-[var(--text)] sm:text-3xl">
          {STEP_LABELS[step - 1]}
        </h1>
        <div className="mt-3 grid grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className={
                'h-1.5 rounded-full transition ' +
                (n <= step ? 'bg-[#2563EB]' : 'bg-[var(--surface-muted)]')
              }
            />
          ))}
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="mb-4 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        {/* STEP 1: Ce post oferi? */}
        {step === 1 && (
          <div className="space-y-4">
            {previousJobs.length > 0 && !editJobId && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3.5">
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--text)]">
                  <Copy className="h-3.5 w-3.5 text-[#2563EB]" /> Duplică un job anterior
                </label>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) handleDuplicateJob(e.target.value);
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                >
                  <option value="">Alege un job anterior pentru copiere...</option>
                  {previousJobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.title} ({j.city})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                Titlul postului *
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="ex. Electrician instalații rezidențiale"
                className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-base text-[var(--text)]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">Domeniu</label>
              <select
                value={form.domain}
                onChange={(e) => setForm({ ...form, domain: e.target.value })}
                className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-base text-[var(--text)]"
              >
                {JOB_DOMAINS.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                  Localitate *
                </label>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  placeholder="ex. Constanța"
                  className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-base text-[var(--text)]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">Județ</label>
                <input
                  type="text"
                  value={form.county}
                  onChange={(e) => setForm({ ...form, county: e.target.value })}
                  placeholder="ex. Constanța"
                  className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-base text-[var(--text)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                  Nume firmă afișat
                </label>
                <input
                  type="text"
                  value={form.companyName}
                  onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  placeholder="ex. SC Electro Construct SRL"
                  className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-base text-[var(--text)]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                  Nr. posturi disponibile
                </label>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={form.positionsCount}
                  onChange={(e) => setForm({ ...form, positionsCount: Number(e.target.value) || 1 })}
                  className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-base text-[var(--text)]"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Detalii și condiții */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <label className="mb-2 block text-sm font-bold text-[var(--text)]">Salariu</label>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { v: 'range', l: 'Interval' },
                    { v: 'fixed', l: 'Fix' },
                    { v: 'negotiable', l: 'Negociabil' },
                    { v: 'confidential', l: 'Confidențial' },
                  ] as const
                ).map((o) => (
                  <button
                    key={o.v}
                    type="button"
                    onClick={() => setForm({ ...form, salaryMode: o.v })}
                    className={
                      'min-h-[40px] rounded-full border px-4 text-sm font-semibold transition ' +
                      (form.salaryMode === o.v
                        ? 'border-[#2563EB] bg-[#2563EB] text-white'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]')
                    }
                  >
                    {o.l}
                  </button>
                ))}
              </div>

              {(form.salaryMode === 'fixed' || form.salaryMode === 'range') && (
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <input
                    type="number"
                    placeholder={form.salaryMode === 'fixed' ? 'Sumă' : 'Minim'}
                    value={form.salaryMin}
                    onChange={(e) => setForm({ ...form, salaryMin: e.target.value })}
                    className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                  />
                  {form.salaryMode === 'range' && (
                    <input
                      type="number"
                      placeholder="Maxim"
                      value={form.salaryMax}
                      onChange={(e) => setForm({ ...form, salaryMax: e.target.value })}
                      className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                    />
                  )}
                  <select
                    value={form.currency}
                    onChange={(e) => setForm({ ...form, currency: e.target.value as 'RON' | 'EUR' })}
                    className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                  >
                    <option value="RON">RON (lei)</option>
                    <option value="EUR">EUR (€)</option>
                  </select>
                  <select
                    value={form.salaryType}
                    onChange={(e) => setForm({ ...form, salaryType: e.target.value as 'Net' | 'Brut' })}
                    className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                  >
                    <option value="Net">Net</option>
                    <option value="Brut">Brut</option>
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">Tip program</label>
                <select
                  value={form.schedule}
                  onChange={(e) => setForm({ ...form, schedule: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                >
                  {JOB_SCHEDULE_OPTIONS.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">Mod de lucru</label>
                <select
                  value={form.workMode}
                  onChange={(e) => setForm({ ...form, workMode: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                >
                  {JOB_WORK_MODE_OPTIONS.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">Tip contract</label>
                <select
                  value={form.contractType}
                  onChange={(e) => setForm({ ...form, contractType: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                >
                  {JOB_CONTRACT_OPTIONS.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">Experiență necesară</label>
                <select
                  value={form.experience}
                  onChange={(e) => setForm({ ...form, experience: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                >
                  {JOB_EXPERIENCE_OPTIONS.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">Nivel studii</label>
                <select
                  value={form.education}
                  onChange={(e) => setForm({ ...form, education: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                >
                  {JOB_EDUCATION_OPTIONS.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                  Cazare / Transport asigurat
                </label>
                <select
                  value={form.accommodationTransport}
                  onChange={(e) => setForm({ ...form, accommodationTransport: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                >
                  {JOB_ACCOMMODATION_OPTIONS.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                Data începerii (opțional)
              </label>
              <input
                type="text"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                placeholder="ex. Imediat / 15 ianuarie"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-base text-[var(--text)]"
              />
            </div>
          </div>
        )}

        {/* STEP 3: Descriere */}
        {step === 3 && (
          <div className="space-y-5">
            <div>
              <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                Despre rol *
              </label>
              <textarea
                rows={4}
                value={form.aboutRole}
                onChange={(e) => setForm({ ...form, aboutRole: e.target.value })}
                placeholder="Prezintă pe scurt echipa, postul și mediul de lucru..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-base text-[var(--text)]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                Ce vei face (responsabilități)
              </label>
              <textarea
                rows={3}
                value={form.responsibilities}
                onChange={(e) => setForm({ ...form, responsibilities: e.target.value })}
                placeholder="- Montaj și verificare tablouri electrice..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-base text-[var(--text)]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                Ce cerem
              </label>
              <textarea
                rows={3}
                value={form.requirements}
                onChange={(e) => setForm({ ...form, requirements: e.target.value })}
                placeholder="- Seriozitate, permis cat. B..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-base text-[var(--text)]"
              />
            </div>

            <div>
              <span className="mb-2 block text-sm font-bold text-[var(--text)]">Beneficii oferite</span>
              <div className="flex flex-wrap gap-2">
                {JOB_BENEFIT_OPTIONS.map((b) => {
                  const active = form.benefits.includes(b);
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setForm({ ...form, benefits: toggleChip(form.benefits, b) })}
                      className={
                        'min-h-[38px] rounded-full border px-3.5 text-xs font-semibold transition ' +
                        (active
                          ? 'border-[#2563EB] bg-[#2563EB] text-white'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]')
                      }
                    >
                      {b}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="mb-2 block text-sm font-bold text-[var(--text)]">Permis cerut</span>
              <div className="flex flex-wrap gap-2">
                {JOB_DRIVING_OPTIONS.map((d) => {
                  const active = form.drivingLicenses.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() =>
                        setForm({ ...form, drivingLicenses: toggleChip(form.drivingLicenses, d) })
                      }
                      className={
                        'min-h-[38px] rounded-full border px-3.5 text-xs font-semibold transition ' +
                        (active
                          ? 'border-[#2563EB] bg-[#2563EB] text-white'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]')
                      }
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="mb-2 block text-sm font-bold text-[var(--text)]">Limbi străine</span>
              <div className="flex flex-wrap gap-2">
                {JOB_LANGUAGE_OPTIONS.map((l) => {
                  const active = form.languages.includes(l);
                  return (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setForm({ ...form, languages: toggleChip(form.languages, l) })}
                      className={
                        'min-h-[38px] rounded-full border px-3.5 text-xs font-semibold transition ' +
                        (active
                          ? 'border-[#2563EB] bg-[#2563EB] text-white'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]')
                      }
                    >
                      {l}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: Cum primesc aplicările? + Previzualizare */}
        {step === 4 && (
          <div className="space-y-5">
            <div className="space-y-2.5">
              {(
                [
                  {
                    v: 'zoona' as const,
                    title: 'Prin Zoona (recomandat)',
                    desc: 'Candidații aplică dintr-o atingere cu CV-ul din profil, iar aplicările ajung grupate pe job în Mesaje.',
                  },
                  {
                    v: 'external' as const,
                    title: 'Pe site-ul nostru',
                    desc: 'Candidații sunt redirecționați către formularul de pe site-ul firmei (numărăm click-urile).',
                  },
                  {
                    v: 'both' as const,
                    title: 'Ambele metode',
                    desc: 'Candidatul alege între aplicarea rapidă prin Zoona sau pe site-ul firmei.',
                  },
                ]
              ).map((opt) => (
                <button
                  key={opt.v}
                  type="button"
                  onClick={() => setForm({ ...form, applyMethod: opt.v })}
                  className={
                    'flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition ' +
                    (form.applyMethod === opt.v
                      ? 'border-[#2563EB] bg-[#EFF6FF]/60 dark:bg-[#1E3A8A]/25'
                      : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]/50')
                  }
                >
                  <span
                    className={
                      'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ' +
                      (form.applyMethod === opt.v
                        ? 'border-[#2563EB] bg-[#2563EB] text-white'
                        : 'border-[var(--border)]')
                    }
                  >
                    {form.applyMethod === opt.v && <Check className="h-3 w-3" />}
                  </span>
                  <div>
                    <p className="font-bold text-[var(--text)]">{opt.title}</p>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">{opt.desc}</p>
                  </div>
                </button>
              ))}
            </div>

            {(form.applyMethod === 'external' || form.applyMethod === 'both') && (
              <div>
                <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                  Link către formularul de aplicare *
                </label>
                <input
                  type="url"
                  value={form.externalUrl}
                  onChange={(e) => setForm({ ...form, externalUrl: e.target.value })}
                  placeholder="https://firma-ta.ro/cariere/electrician"
                  className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-base text-[var(--text)]"
                />
              </div>
            )}

            {/* Previzualizare live */}
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Previzualizare în lista /joburi
              </p>
              <div className="mt-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <h2 className="text-[17px] font-bold text-[var(--text)]">
                  {form.title || 'Titlul postului'}
                </h2>
                <p className="mt-0.5 text-sm text-[var(--text-muted)]">
                  {form.companyName || 'Firma ta'} · {form.city || 'Oraș'} · Acum
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-xs font-semibold text-[#047857] dark:bg-[#064E3B]/40 dark:text-[#6EE7B7]">
                    {formatJobSalary({
                      salaryMode: form.salaryMode,
                      salaryMin: Number(form.salaryMin) || null,
                      salaryMax: Number(form.salaryMax) || null,
                      currency: form.currency,
                      salaryType: form.salaryType,
                    })}
                  </span>
                  <span className="rounded-lg bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--text-muted)]">
                    {form.schedule}
                  </span>
                  <span className="rounded-lg bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--text-muted)]">
                    {form.workMode}
                  </span>
                  {form.applyMethod === 'external' ? (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--text-muted)]">
                      Site-ul firmei <ExternalLink className="h-3 w-3" />
                    </span>
                  ) : (
                    <span className="rounded-lg bg-[#F5F3FF] px-2.5 py-1 text-xs font-semibold text-[#6D28D9] dark:bg-[#2E1065] dark:text-[#C4B5FD]">
                      Aplici prin Zoona
                    </span>
                  )}
                </div>
              </div>
              <p className="mt-3 text-xs text-[var(--text-muted)]">
                Publicare <strong>gratuită 30 de zile</strong>. Opțiunile de promovare vor fi
                disponibile în curând.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Glass Bottom Stepper (reusing /publica glass stepper pattern, section 13.1) */}
      <div className="zoona-glass-dock fixed bottom-4 left-3 right-3 z-40 mx-auto flex max-w-[540px] items-center justify-between gap-2 rounded-full p-1.5">
        {step === 1 ? (
          <Link
            href="/joburi"
            aria-label="Acasă joburi"
            className="flex h-11 min-h-[44px] w-11 min-w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--text)] transition hover:bg-[var(--surface-muted)]"
          >
            <Home className="h-5 w-5" />
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setStep(step - 1);
            }}
            aria-label="Pasul anterior"
            className="flex h-11 min-h-[44px] w-11 min-w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--text)] transition hover:bg-[var(--surface-muted)]"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        )}

        <div className="min-w-0 flex-1 text-center">
          <span className="block truncate text-xs font-bold text-[var(--text)]">
            {step}/4 · {STEP_LABELS[step - 1]}
          </span>
        </div>

        <button
          type="button"
          disabled={publishing}
          onClick={handleNext}
          className={
            'inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-5 text-sm font-bold text-white shadow-sm transition active:scale-95 disabled:opacity-60 ' +
            (step === 4
              ? 'bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#FB923C] dark:text-[#0B1120]'
              : 'bg-[#2563EB] hover:bg-[#1D4ED8]')
          }
        >
          {publishing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : step === 4 ? (
            <span>Publică jobul</span>
          ) : (
            <>
              <span>Continuă</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
