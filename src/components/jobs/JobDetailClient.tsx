'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Globe,
  GraduationCap,
  Heart,
  Loader2,
  MapPin,
  MessageCircle,
  Send,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useMarketplace } from '@/components/MarketplaceProvider';
import { getJobApplyLegalNoteLong } from '@/content/legal/joburi-aplicare';
import { emitJobDockState, onJobDockAction } from '@/lib/jobs-dock-bridge';
import {
  JOB_APP_STATUS_META,
  formatBucharestDate,
  formatBucharestRelative,
  formatJobSalary,
  getCompanyInitials,
  getJobDomainName,
  isCvUsableForApply,
  type CandidateCV,
  type JobApplicationDoc,
  type JobListing,
} from '@/lib/jobs-types';
import {
  fetchApplicationForJob,
  fetchCandidateCv,
  fetchSavedJobs,
  submitJobApplication,
  toggleSavedJob,
} from '@/lib/jobs-v2-service';

type SheetState =
  | null
  | 'choose_both'
  | 'apply_with_cv'
  | 'no_cv'
  | 'external_confirm'
  | 'applied_success';

export function JobDetailClient({ job }: { job: JobListing }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser, openAuthModal } = useMarketplace();

  const [saved, setSaved] = useState(false);
  const [cv, setCv] = useState<CandidateCV | null>(null);
  const [existingApp, setExistingApp] = useState<JobApplicationDoc | null>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const isOwner = Boolean(currentUser?.id && currentUser.id === job.ownerUid);
  const isExpiredOrClosed = job.status !== 'active';
  const salaryText = formatJobSalary(job);
  const legalNote = getJobApplyLegalNoteLong(job.companyName);

  // Restore draft message if returning from /cont/cv
  useEffect(() => {
    try {
      const savedDraft = sessionStorage.getItem('zoona_job_apply_msg_' + job.id);
      if (savedDraft) setMessage(savedDraft);
    } catch {
      // ignore
    }
  }, [job.id]);

  useEffect(() => {
    if (!currentUser?.id) {
      setCv(null);
      setExistingApp(null);
      setSaved(false);
      return;
    }
    let alive = true;
    Promise.all([
      fetchCandidateCv(currentUser.id),
      fetchApplicationForJob(job.id, currentUser.id),
      fetchSavedJobs(currentUser.id),
    ])
      .then(([loadedCv, loadedApp, savedList]) => {
        if (!alive) return;
        setCv(loadedCv);
        setExistingApp(loadedApp);
        setSaved(savedList.some((s) => s.jobId === job.id));
        if (
          searchParams.get('apply') === '1' &&
          !loadedApp &&
          job.status === 'active' &&
          isCvUsableForApply(loadedCv)
        ) {
          setSheet('apply_with_cv');
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [currentUser?.id, job.id, job.status, searchParams]);

  const handleToggleSave = useCallback(async () => {
    if (!currentUser?.id) {
      openAuthModal();
      return;
    }
    const prev = saved;
    setSaved(!prev);
    try {
      await toggleSavedJob(
        currentUser.id,
        {
          jobId: job.id,
          title: job.title,
          companyName: job.companyName,
          city: job.city,
          salaryText,
          applyMethod: job.applyMethod,
          schedule: job.schedule,
          workMode: job.workMode,
          savedAt: new Date().toISOString(),
        },
        prev
      );
    } catch {
      setSaved(prev);
    }
  }, [currentUser?.id, job, openAuthModal, salaryText, saved]);

  const startZoonaApply = useCallback(() => {
    if (!currentUser?.id) {
      openAuthModal();
      return;
    }
    if (isCvUsableForApply(cv)) {
      setSheet('apply_with_cv');
    } else {
      setSheet('no_cv');
    }
  }, [currentUser?.id, cv, openAuthModal]);

  const handlePrimaryClick = useCallback(() => {
    if (isOwner) {
      router.push('/joburi/angajator?tab=candidati&jobId=' + job.id);
      return;
    }
    if (isExpiredOrClosed) return;
    if (existingApp) {
      router.push('/mesaje?tab=joburi&thread=' + existingApp.threadId);
      return;
    }
    if (job.applyMethod === 'external') {
      setSheet('external_confirm');
      return;
    }
    if (job.applyMethod === 'both') {
      setSheet('choose_both');
      return;
    }
    startZoonaApply();
  }, [existingApp, isExpiredOrClosed, isOwner, job.applyMethod, job.id, router, startZoonaApply]);

  const handleSubmitApplication = useCallback(async () => {
    if (!currentUser?.id || !cv || submitting) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      const { application } = await submitJobApplication({
        job,
        candidateUid: currentUser.id,
        cv,
        message,
      });
      setExistingApp(application);
      setSheet('applied_success');
      try {
        sessionStorage.removeItem('zoona_job_apply_msg_' + job.id);
      } catch {
        // ignore
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Nu am putut trimite aplicarea. Încearcă din nou.'
      );
    } finally {
      setSubmitting(false);
    }
  }, [currentUser?.id, cv, job, message, submitting]);

  const handleExternalContinue = () => {
    if (!job.externalUrl) return;
    fetch('/api/jobs/' + encodeURIComponent(job.id) + '/external-click', {
      method: 'POST',
      keepalive: true,
    }).catch(() => {});
    window.open(job.externalUrl, '_blank', 'noopener,noreferrer');
    setSheet(null);
  };

  const goToCvBuilder = (uploadPdf?: boolean) => {
    try {
      if (message.trim()) {
        sessionStorage.setItem('zoona_job_apply_msg_' + job.id, message.trim());
      }
    } catch {
      // ignore
    }
    const qs = new URLSearchParams({ returnToJob: job.id });
    if (uploadPdf) qs.set('focus', 'pdf');
    router.push('/cont/cv?' + qs.toString());
  };

  // Compute primary button label
  let primaryLabel = 'Aplică';
  let primaryVariant: 'primary' | 'applied' | 'employer' | 'expired' = 'primary';
  let primaryExternal = false;

  if (isOwner) {
    primaryLabel = 'Vezi candidații (' + (job.applicationsCount || 0) + ')';
    primaryVariant = 'employer';
  } else if (isExpiredOrClosed) {
    primaryLabel = 'Job expirat';
    primaryVariant = 'expired';
  } else if (existingApp) {
    primaryLabel = 'Ai aplicat · ' + JOB_APP_STATUS_META[existingApp.status].label;
    primaryVariant = 'applied';
  } else if (job.applyMethod === 'external') {
    primaryLabel = 'Aplică pe site-ul firmei';
    primaryExternal = true;
  }

  // Sync contextual bottom bar & Glass Dock (section 13.1)
  useEffect(() => {
    if (sheet === 'apply_with_cv') {
      emitJobDockState({
        mode: 'apply_sheet',
        jobId: job.id,
        primaryLabel: submitting ? 'Se trimite...' : 'Trimite aplicarea',
        primaryLoading: submitting,
      });
    } else if (sheet === 'no_cv') {
      emitJobDockState({
        mode: 'no_cv_sheet',
        jobId: job.id,
        primaryLabel: 'Creează CV-ul meu',
      });
    } else {
      emitJobDockState({
        mode: 'job_detail',
        jobId: job.id,
        backHref: '/joburi',
        saved,
        primaryLabel,
        primaryVariant,
        primaryExternal,
        secondaryHref: isExpiredOrClosed ? '/joburi?domain=' + encodeURIComponent(job.domain) : undefined,
        secondaryLabel: 'Joburi similare',
      });
    }
  }, [sheet, submitting, saved, primaryLabel, primaryVariant, primaryExternal, isExpiredOrClosed, job.id, job.domain]);

  useEffect(() => {
    return onJobDockAction((action) => {
      if (action === 'back') {
        if (sheet) setSheet(null);
        else router.push('/joburi');
      } else if (action === 'save') {
        handleToggleSave();
      } else if (action === 'primary') {
        if (sheet === 'apply_with_cv') {
          handleSubmitApplication();
        } else if (sheet === 'no_cv') {
          goToCvBuilder(false);
        } else {
          handlePrimaryClick();
        }
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet, handleToggleSave, handleSubmitApplication, handlePrimaryClick]);

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 pb-16 pt-4 sm:px-6 lg:pt-6">
      {/* Breadcrumb */}
      <div className="mb-4 flex items-center gap-2 text-sm text-[var(--text-muted)]">
        <Link
          href="/joburi"
          className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-[var(--text)] hover:text-[#2563EB]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Toate joburile</span>
        </Link>
        <span aria-hidden="true">/</span>
        <span className="truncate">{getJobDomainName(job.domain)}</span>
      </div>

      {isExpiredOrClosed && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <span>Acest job nu mai acceptă aplicări (expirat sau închis).</span>
          <Link
            href={'/joburi?domain=' + encodeURIComponent(job.domain)}
            className="font-bold text-[#2563EB] underline dark:text-[#60A5FA]"
          >
            Vezi joburi similare →
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Left Main Content */}
        <article className="space-y-5">
          {/* Header Card */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[var(--border)] bg-[#EFF6FF] text-base font-extrabold text-[#1D4ED8] dark:bg-[#1E3A8A]/40 dark:text-[#93C5FD]">
                {job.companyLogo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={job.companyLogo} alt={job.companyName} className="h-full w-full object-cover" />
                ) : (
                  <span>{getCompanyInitials(job.companyName)}</span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-[var(--text-muted)]">
                  <span className="text-[var(--text)]">{job.companyName}</span>
                  {job.companyVerifiedCui && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] px-2 py-0.5 text-xs font-bold text-[#2563EB] dark:bg-[#1E3A8A]/40 dark:text-[#60A5FA]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Firmă verificată CUI
                    </span>
                  )}
                </div>
                <h1 className="mt-1.5 font-heading text-[24px] font-extrabold leading-tight text-[var(--text)] sm:text-[30px]">
                  {job.title}
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-4 w-4" />
                    {job.city}
                    {job.county ? ', ' + job.county : ''}
                  </span>
                  <span>·</span>
                  <span>Publicat {formatBucharestRelative(job.publishedAt)}</span>
                  <span>·</span>
                  <span>Expiră la {formatBucharestDate(job.expiresAt)}</span>
                </div>
              </div>
            </div>

            {/* Key Tags */}
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="inline-flex items-center rounded-xl bg-[#ECFDF5] px-3 py-1.5 text-sm font-bold text-[#047857] dark:bg-[#064E3B]/40 dark:text-[#6EE7B7]">
                {salaryText}
              </span>
              {job.applyMethod !== 'external' && (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5F3FF] px-3 py-1.5 text-sm font-semibold text-[#6D28D9] dark:bg-[#2E1065] dark:text-[#C4B5FD]">
                  <FileText className="h-4 w-4" />
                  Aplici prin Zoona
                </span>
              )}
              {(job.applyMethod === 'external' || job.applyMethod === 'both') && (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--surface-muted)] px-3 py-1.5 text-sm font-semibold text-[var(--text-muted)]">
                  <ExternalLink className="h-4 w-4" />
                  Aplicare pe site-ul firmei
                </span>
              )}
            </div>

            {/* Details Grid */}
            <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-[var(--border)] pt-5 sm:grid-cols-3">
              <div className="rounded-xl bg-[var(--surface-muted)]/60 p-3">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                  <Clock className="h-3.5 w-3.5" /> Program
                </dt>
                <dd className="mt-1 text-sm font-bold text-[var(--text)]">{job.schedule || 'Full-time'}</dd>
              </div>
              <div className="rounded-xl bg-[var(--surface-muted)]/60 p-3">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                  <Briefcase className="h-3.5 w-3.5" /> Mod de lucru
                </dt>
                <dd className="mt-1 text-sm font-bold text-[var(--text)]">{job.workMode || 'La sediu'}</dd>
              </div>
              <div className="rounded-xl bg-[var(--surface-muted)]/60 p-3">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                  <FileText className="h-3.5 w-3.5" /> Contract
                </dt>
                <dd className="mt-1 text-sm font-bold text-[var(--text)]">{job.contractType || 'Nedeterminat'}</dd>
              </div>
              <div className="rounded-xl bg-[var(--surface-muted)]/60 p-3">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                  <Users className="h-3.5 w-3.5" /> Experiență
                </dt>
                <dd className="mt-1 text-sm font-bold text-[var(--text)]">{job.experience || 'Orice nivel'}</dd>
              </div>
              <div className="rounded-xl bg-[var(--surface-muted)]/60 p-3">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                  <GraduationCap className="h-3.5 w-3.5" /> Studii
                </dt>
                <dd className="mt-1 text-sm font-bold text-[var(--text)]">{job.education || 'Calificat / Liceu'}</dd>
              </div>
              <div className="rounded-xl bg-[var(--surface-muted)]/60 p-3">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                  <Calendar className="h-3.5 w-3.5" /> Posturi / Începere
                </dt>
                <dd className="mt-1 text-sm font-bold text-[var(--text)]">
                  {job.positionsCount || 1} {job.positionsCount === 1 ? 'post' : 'posturi'}
                  {job.startDate ? ' · ' + job.startDate : ''}
                </dd>
              </div>
            </dl>
          </div>

          {/* Description Sections */}
          <div className="space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
            {job.description?.aboutRole && (
              <section>
                <h2 className="font-heading text-lg font-bold text-[var(--text)]">Despre rol</h2>
                <p className="mt-2 whitespace-pre-line text-base leading-relaxed text-[var(--text)]">
                  {job.description.aboutRole}
                </p>
              </section>
            )}

            {job.description?.responsibilities && (
              <section className="border-t border-[var(--border)] pt-5">
                <h2 className="font-heading text-lg font-bold text-[var(--text)]">Ce vei face</h2>
                <p className="mt-2 whitespace-pre-line text-base leading-relaxed text-[var(--text)]">
                  {job.description.responsibilities}
                </p>
              </section>
            )}

            {job.description?.requirements && (
              <section className="border-t border-[var(--border)] pt-5">
                <h2 className="font-heading text-lg font-bold text-[var(--text)]">Ce cerem</h2>
                <p className="mt-2 whitespace-pre-line text-base leading-relaxed text-[var(--text)]">
                  {job.description.requirements}
                </p>
              </section>
            )}

            {job.benefits && job.benefits.length > 0 && (
              <section className="border-t border-[var(--border)] pt-5">
                <h2 className="font-heading text-lg font-bold text-[var(--text)]">Beneficii oferite</h2>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {job.benefits.map((b) => (
                    <span
                      key={b}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-sm font-medium text-[var(--text)]"
                    >
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      {b}
                    </span>
                  ))}
                </div>
              </section>
            )}

            {((job.drivingLicenses && job.drivingLicenses.length > 0) ||
              (job.languages && job.languages.length > 0)) && (
              <section className="grid grid-cols-1 gap-4 border-t border-[var(--border)] pt-5 sm:grid-cols-2">
                {job.drivingLicenses && job.drivingLicenses.length > 0 && (
                  <div>
                    <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--text)]">
                      <Car className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" /> Permis de conducere
                    </h3>
                    <p className="mt-1 text-sm text-[var(--text-muted)]">
                      {job.drivingLicenses.join(', ')}
                    </p>
                  </div>
                )}
                {job.languages && job.languages.length > 0 && (
                  <div>
                    <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--text)]">
                      <Globe className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" /> Limbi străine
                    </h3>
                    <p className="mt-1 text-sm text-[var(--text-muted)]">{job.languages.join(', ')}</p>
                  </div>
                )}
              </section>
            )}
          </div>
        </article>

        {/* Right Sticky Action Card (Desktop) */}
        <aside className="hidden lg:block">
          <div className="sticky top-20 space-y-4">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs">
              <div className="text-lg font-extrabold text-[var(--text)]">{salaryText}</div>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                {job.schedule} · {job.workMode}
              </p>

              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  disabled={isExpiredOrClosed}
                  onClick={handlePrimaryClick}
                  className={
                    'flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold shadow-sm transition ' +
                    (isExpiredOrClosed
                      ? 'cursor-not-allowed bg-[var(--surface-muted)] text-[var(--text-muted)]'
                      : existingApp
                      ? 'bg-[#F5F3FF] text-[#6D28D9] ring-1 ring-[#6D28D9]/30 hover:bg-[#EDE9FE] dark:bg-[#2E1065] dark:text-[#C4B5FD]'
                      : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]')
                  }
                >
                  <span>{primaryLabel}</span>
                  {primaryExternal && !isExpiredOrClosed && <ExternalLink className="h-4 w-4" />}
                </button>

                {job.applyMethod === 'both' && !existingApp && !isOwner && !isExpiredOrClosed && (
                  <button
                    type="button"
                    onClick={() => setSheet('external_confirm')}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-muted)]"
                  >
                    <span>Aplică pe site-ul firmei</span>
                    <ExternalLink className="h-4 w-4" />
                  </button>
                )}

                {!isOwner && (
                  <button
                    type="button"
                    onClick={handleToggleSave}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-muted)]"
                  >
                    <Heart className={'h-4 w-4 ' + (saved ? 'fill-current text-[#DC2626]' : '')} />
                    <span>{saved ? 'Job salvat' : 'Salvează jobul'}</span>
                  </button>
                )}
              </div>

              <div className="mt-4 border-t border-[var(--border)] pt-4 text-xs text-[var(--text-muted)]">
                <p className="font-semibold text-[var(--text)]">{job.companyName}</p>
                {job.companyVerifiedCui && (
                  <p className="mt-0.5 inline-flex items-center gap-1 text-[#2563EB] dark:text-[#60A5FA]">
                    <ShieldCheck className="h-3.5 w-3.5" /> CUI verificat la ANAF
                  </p>
                )}
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* SHEET 1: Choose apply method (when applyMethod === 'both') */}
      {sheet === 'choose_both' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Alege cum aplici"
          onClick={() => setSheet(null)}
          className="fixed inset-0 z-[95] flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[22px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-extrabold text-[var(--text)]">
                Cum vrei să aplici?
              </h2>
              <button
                type="button"
                onClick={() => setSheet(null)}
                aria-label="Închide"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                onClick={() => startZoonaApply()}
                className="flex min-h-[52px] w-full items-center justify-between rounded-xl bg-[#2563EB] px-4 text-left text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
              >
                <span>Prin Zoona cu CV-ul din profil</span>
                <Send className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setSheet('external_confirm')}
                className="flex min-h-[52px] w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-left text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-muted)]"
              >
                <span>Pe site-ul firmei</span>
                <ExternalLink className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SHEET 2: Apply with CV from profile */}
      {sheet === 'apply_with_cv' && cv && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Aplici cu CV-ul din profil"
          onClick={() => setSheet(null)}
          className="fixed inset-0 z-[95] flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[22px] border border-[var(--border)] bg-[var(--surface)] p-5 pb-24 shadow-2xl sm:rounded-2xl sm:pb-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-extrabold text-[var(--text)]">
                Aplici cu CV-ul din profil
              </h2>
              <button
                type="button"
                onClick={() => setSheet(null)}
                aria-label="Închide"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* CV Preview Card */}
            <div className="mt-4 rounded-xl border border-[#6D28D9]/25 bg-[#F5F3FF] p-4 dark:border-[#C4B5FD]/25 dark:bg-[#2E1065]/50">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-[var(--text)]">{cv.personal.fullName}</p>
                  <p className="text-sm text-[var(--text-muted)]">
                    {cv.personal.title || 'Candidat'}
                    {cv.personal.city ? ' · ' + cv.personal.city : ''}
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    {cv.experience.length} experiențe · {cv.skills.length} competențe
                    {cv.pdfName ? ' · PDF: ' + cv.pdfName : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => goToCvBuilder(false)}
                  className="min-h-[36px] shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[#2563EB] dark:text-[#60A5FA]"
                >
                  Vezi / Editează
                </button>
              </div>
            </div>

            {/* Optional Message */}
            <div className="mt-4">
              <label
                htmlFor="apply-message"
                className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
              >
                Mesaj pentru angajator (opțional)
              </label>
              <textarea
                id="apply-message"
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="ex. Bună ziua, am experiență de 5 ani în domeniu și pot începe imediat."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-base text-[var(--text)] focus:border-[#2563EB] focus:outline-none"
              />
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                Angajatorul primește aplicarea în Mesaje, marcată „Aplicare”.
              </p>
            </div>

            {submitError && (
              <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                {submitError}
              </p>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmitApplication}
              className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>{submitting ? 'Se trimite...' : 'Trimite aplicarea'}</span>
            </button>

            {/* VERBATIM Legal Note */}
            <p className="mt-3 text-xs leading-relaxed text-[var(--text-muted)]">
              {legalNote.beforeLink}
              <Link
                href={legalNote.linkHref}
                className="font-semibold text-[#2563EB] underline dark:text-[#60A5FA]"
              >
                {legalNote.linkLabel}
              </Link>
              {legalNote.afterLink}
            </p>
          </div>
        </div>
      )}

      {/* SHEET 3: No CV yet */}
      {sheet === 'no_cv' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ai nevoie de un CV ca să aplici"
          onClick={() => setSheet(null)}
          className="fixed inset-0 z-[95] flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[22px] border border-[var(--border)] bg-[var(--surface)] p-5 pb-24 shadow-2xl sm:rounded-2xl sm:pb-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-extrabold text-[var(--text)]">
                Ai nevoie de un CV ca să aplici
              </h2>
              <button
                type="button"
                onClick={() => setSheet(null)}
                aria-label="Închide"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              Îți completezi CV-ul o singură dată în profil, apoi aplici dintr-o atingere la orice
              job pe Zoona.
            </p>
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => goToCvBuilder(false)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
              >
                <FileText className="h-4 w-4" />
                <span>Creează CV-ul meu</span>
              </button>
              <button
                type="button"
                onClick={() => goToCvBuilder(true)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-muted)]"
              >
                <span>Încarcă un CV PDF</span>
              </button>
            </div>
            <p className="mt-3 text-center text-xs text-[var(--text-muted)]">
              După ce salvezi CV-ul, te aducem înapoi la acest job.
            </p>
          </div>
        </div>
      )}

      {/* SHEET 4: External apply confirmation */}
      {sheet === 'external_confirm' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vei fi dus pe site-ul angajatorului"
          onClick={() => setSheet(null)}
          className="fixed inset-0 z-[95] flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[22px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-extrabold text-[var(--text)]">
                Vei fi dus pe site-ul angajatorului
              </h2>
              <button
                type="button"
                onClick={() => setSheet(null)}
                aria-label="Închide"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              Aplicarea se face direct pe site-ul firmei <strong>{job.companyName}</strong>. Zoona
              nu trimite niciun CV către acest site extern.
            </p>
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={handleExternalContinue}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
              >
                <span>Continuă pe site-ul firmei</span>
                <ExternalLink className="h-4 w-4" />
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSheet(null)}
                  className="min-h-[44px] rounded-xl border border-[var(--border)] text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-muted)]"
                >
                  Rămâi pe Zoona
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleToggleSave();
                    setSheet(null);
                  }}
                  className="min-h-[44px] rounded-xl border border-[var(--border)] text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-muted)]"
                >
                  {saved ? 'Job salvat' : 'Salvează jobul'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SHEET 5: Application Sent Confirmation */}
      {sheet === 'applied_success' && existingApp && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Aplicare trimisă"
          onClick={() => setSheet(null)}
          className="fixed inset-0 z-[95] flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[22px] border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-2xl sm:rounded-2xl"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="mt-4 font-heading text-xl font-extrabold text-[var(--text)]">
              Ai aplicat · Trimisă
            </h2>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              {job.companyName} a primit CV-ul tău în Mesaje. Vei vedea acolo când aplicarea este
              văzută sau primești un răspuns.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <Link
                href={'/mesaje?tab=joburi&thread=' + existingApp.threadId}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-sm font-bold text-white"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Deschide conversația</span>
              </Link>
              <button
                type="button"
                onClick={() => setSheet(null)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] text-sm font-semibold text-[var(--text)]"
              >
                Înapoi la job
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
