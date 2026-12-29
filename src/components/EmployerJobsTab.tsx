'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Pause,
  Phone,
  Play,
  PlusCircle,
  RefreshCw,
  Save,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useMarketplace } from '@/components/MarketplaceProvider';
import { isBusinessUser } from '@/lib/business-account';
import { auth } from '@/lib/firebase';
import { exportJobProfileToPdf } from '@/lib/cv-pdf-export';
import {
  fetchEmployerJobApplications,
  JOB_APPLICATION_STATUS_META,
  updateJobApplicationByEmployer,
} from '@/lib/jobs-service';
import { getDaysRemaining, getEffectiveListingStatus } from '@/lib/listing-lifecycle';
import type { JobApplication, JobApplicationStatus } from '@/lib/types';

function formatRoDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('ro-RO', {
      timeZone: 'Europe/Bucharest',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function EmployerJobsTab() {
  const router = useRouter();
  const {
    currentUser,
    listings,
    updateListing,
    republishListing,
    sendMessage,
    showToast,
  } = useMarketplace();

  const [subTab, setSubTab] = useState<'jobs' | 'candidates'>('jobs');
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [jobFilter, setJobFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | JobApplicationStatus>('all');
  const [selectedApp, setSelectedApp] = useState<JobApplication | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const loadApplications = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const list = await fetchEmployerJobApplications(currentUser.id);
      setApplications(list);
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  const myJobs = useMemo(
    () =>
      listings.filter(
        (l) => currentUser && l.user_id === currentUser.id && l.category_id === 'cat-munca'
      ),
    [listings, currentUser]
  );

  const countsByJob = useMemo(() => {
    const map: Record<string, { total: number; newCount: number }> = {};
    for (const app of applications) {
      if (!map[app.jobId]) map[app.jobId] = { total: 0, newCount: 0 };
      map[app.jobId].total += 1;
      if (app.status === 'new') map[app.jobId].newCount += 1;
    }
    return map;
  }, [applications]);

  const totalNewCount = useMemo(
    () => applications.filter((a) => a.status === 'new').length,
    [applications]
  );

  const filteredApplications = useMemo(() => {
    return applications.filter((app) => {
      if (jobFilter !== 'all' && app.jobId !== jobFilter) return false;
      if (statusFilter !== 'all' && app.status !== statusFilter) return false;
      return true;
    });
  }, [applications, jobFilter, statusFilter]);

  const handleOpenCandidate = async (app: JobApplication) => {
    setSelectedApp(app);
    setNotesDraft(app.employerNotes || '');
    if (app.status === 'new') {
      const now = new Date().toISOString();
      setApplications((prev) =>
        prev.map((item) =>
          item.id === app.id ? { ...item, status: 'seen', updatedAt: now } : item
        )
      );
      setSelectedApp({ ...app, status: 'seen', updatedAt: now });
      try {
        await updateJobApplicationByEmployer(app.id, { status: 'seen' });
      } catch {
        // Ignore transient sync error
      }
    }
  };

  const handleStatusChange = async (newStatus: JobApplicationStatus) => {
    if (!selectedApp) return;
    setUpdatingStatus(true);
    try {
      await updateJobApplicationByEmployer(selectedApp.id, { status: newStatus });
      const now = new Date().toISOString();
      setApplications((prev) =>
        prev.map((item) =>
          item.id === selectedApp.id ? { ...item, status: newStatus, updatedAt: now } : item
        )
      );
      setSelectedApp((prev) => (prev ? { ...prev, status: newStatus, updatedAt: now } : null));
      showToast('Statusul candidatului a fost actualizat.');
    } catch {
      showToast('Nu am putut actualiza statusul. Încearcă din nou.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedApp) return;
    setSavingNotes(true);
    try {
      await updateJobApplicationByEmployer(selectedApp.id, { employerNotes: notesDraft.trim() });
      const now = new Date().toISOString();
      setApplications((prev) =>
        prev.map((item) =>
          item.id === selectedApp.id
            ? { ...item, employerNotes: notesDraft.trim(), updatedAt: now }
            : item
        )
      );
      setSelectedApp((prev) =>
        prev ? { ...prev, employerNotes: notesDraft.trim(), updatedAt: now } : null
      );
      showToast('Notițele interne au fost salvate.');
    } catch {
      showToast('Nu am putut salva notițele.');
    } finally {
      setSavingNotes(false);
    }
  };

  const handleDownloadOriginalPdf = async (app: JobApplication) => {
    if (!app.cvPdfKey) return;
    setDownloadingPdf(true);
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) {
        showToast('Te rugăm să te autentifici din nou.');
        return;
      }
      const res = await fetch(
        `/api/jobs/cv-download?applicationId=${encodeURIComponent(app.id)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.url) {
        showToast(data?.error || 'Nu am putut genera linkul de descărcare PDF.');
        return;
      }
      window.open(data.url, '_blank', 'noopener,noreferrer');
    } catch {
      showToast('Eroare la descărcarea CV-ului PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleExportZoonaPdf = async (app: JobApplication) => {
    setExportingPdf(true);
    try {
      await exportJobProfileToPdf(app.applicantSnapshot);
    } catch {
      showToast('Nu am putut genera CV-ul PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleStartChat = async (app: JobApplication) => {
    const res = await sendMessage(
      app.jobId,
      app.applicantId,
      `Bună ${app.applicantSnapshot.fullName.split(' ')[0] || ''}! Îți mulțumim pentru aplicarea la „${app.jobTitle}”.`
    );
    if (!res.ok) return;
    setSelectedApp(null);
    router.push(res.conversationId ? `/mesaje?c=${encodeURIComponent(res.conversationId)}` : '/mesaje');
  };

  if (!currentUser) {
    return null;
  }

  if (!isBusinessUser(currentUser)) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm sm:p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
          <Building2 className="h-6 w-6" />
        </div>
        <h2 className="mt-4 font-heading text-lg font-extrabold text-[var(--text)]">
          Panoul de angajator este disponibil pentru firme și PFA
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-[var(--text-muted)]">
          Activează gratuit profilul de Firmă / PFA cu CUI-ul verificat la ANAF pentru a publica
          anunțuri de angajare și a gestiona candidații.
        </p>
        <Link
          href="/cont?tab=firma"
          className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
        >
          <Briefcase className="h-4 w-4" />
          Activează profilul Firmă / PFA
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Sub-navigation + primary CTA */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('jobs')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
              subTab === 'jobs'
                ? 'bg-[var(--primary)] text-white'
                : 'border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Briefcase className="h-4 w-4" />
            <span>Anunțurile mele de joburi ({myJobs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('candidates')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
              subTab === 'candidates'
                ? 'bg-[var(--primary)] text-white'
                : 'border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>CV-uri primite ({applications.length})</span>
            {totalNewCount > 0 && (
              <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                {totalNewCount} noi
              </span>
            )}
          </button>
        </div>

        <Link
          href="/publica?categorie=locuri-de-munca"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:opacity-95 sm:text-sm"
        >
          <PlusCircle className="h-4 w-4" />
          <span>Publică un job nou</span>
        </Link>
      </div>

      {/* Sub-tab 1: My job listings */}
      {subTab === 'jobs' && (
        <div className="space-y-3">
          {myJobs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
                <Briefcase className="h-6 w-6" />
              </div>
              <h3 className="mt-3 font-heading text-base font-bold text-[var(--text)]">
                Nu ai publicat încă niciun anunț de angajare
              </h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-[var(--text-muted)] sm:text-sm">
                Publică gratuit oferte de muncă pentru firma ta și primești CV-uri structurate direct
                în acest panou.
              </p>
              <Link
                href="/publica?categorie=locuri-de-munca"
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)]"
              >
                <PlusCircle className="h-4 w-4" />
                Publică primul job gratuit
              </Link>
            </div>
          ) : (
            myJobs.map((job) => {
              const effStatus = getEffectiveListingStatus(job);
              const daysLeft = getDaysRemaining(job);
              const counts = countsByJob[job.id] || { total: 0, newCount: 0 };

              return (
                <div
                  key={job.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/anunt/${job.slug}-${job.id}`}
                        className="truncate font-heading text-sm font-bold text-[var(--text)] hover:text-[var(--primary)] sm:text-base"
                      >
                        {job.title}
                      </Link>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          effStatus === 'active'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : effStatus === 'paused'
                              ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {effStatus === 'active'
                          ? `Activ · ${daysLeft} zile rămase`
                          : effStatus === 'paused'
                            ? 'Pus pe pauză'
                            : effStatus === 'expired'
                              ? 'Expirat'
                              : effStatus}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {job.city}
                        {job.county && job.county !== job.city ? `, ${job.county}` : ''}
                      </span>
                      {(job.salaryFrom || job.salaryTo) && (
                        <span className="font-semibold text-[var(--text)]">
                          {job.salaryFrom ? `${job.salaryFrom}` : ''}
                          {job.salaryFrom && job.salaryTo ? ' – ' : ''}
                          {job.salaryTo ? `${job.salaryTo}` : ''} {job.currency}
                          {job.attributes?.salary_type ? ` (${job.attributes.salary_type})` : ''}
                        </span>
                      )}
                      <span>Publicat: {formatRoDate(job.created_at)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setJobFilter(job.id);
                        setSubTab('candidates');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-3 py-2 text-xs font-bold text-[var(--primary)] transition hover:opacity-90"
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>Candidați: {counts.total}</span>
                      {counts.newCount > 0 && (
                        <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                          {counts.newCount} noi
                        </span>
                      )}
                    </button>

                    <Link
                      href={`/publica?edit=${encodeURIComponent(job.id)}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-2 text-xs font-semibold text-[var(--text)] hover:border-[var(--primary)]"
                    >
                      Editează
                    </Link>

                    {effStatus === 'active' && (
                      <button
                        type="button"
                        onClick={() => updateListing(job.id, { status: 'paused' })}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)]"
                      >
                        <Pause className="h-3.5 w-3.5" />
                        Pauză
                      </button>
                    )}

                    {effStatus === 'paused' && (
                      <button
                        type="button"
                        onClick={() => updateListing(job.id, { status: 'active' })}
                        className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Reactivează
                      </button>
                    )}

                    {effStatus === 'expired' && (
                      <button
                        type="button"
                        onClick={() => republishListing(job.id)}
                        className="inline-flex items-center gap-1 rounded-xl bg-[var(--primary)] px-3 py-2 text-xs font-bold text-white"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Republică gratuit
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Sub-tab 2: Received CVs / Candidates */}
      {subTab === 'candidates' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Filtrează după job
              </label>
              <select
                value={jobFilter}
                onChange={(e) => setJobFilter(e.target.value)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-2 text-xs font-semibold text-[var(--text)] outline-none focus:border-[var(--primary)] sm:text-sm"
              >
                <option value="all">Toate joburile ({applications.length})</option>
                {myJobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title} ({countsByJob[j.id]?.total || 0})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Filtrează după status
              </label>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | JobApplicationStatus)
                }
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-2 text-xs font-semibold text-[var(--text)] outline-none focus:border-[var(--primary)] sm:text-sm"
              >
                <option value="all">Toate statusurile</option>
                {(Object.keys(JOB_APPLICATION_STATUS_META) as JobApplicationStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {JOB_APPLICATION_STATUS_META[st].employerLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-10 text-sm text-[var(--text-muted)]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Se încarcă aplicațiile...
            </div>
          ) : filteredApplications.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center">
              <Users className="mx-auto h-10 w-10 text-[var(--text-muted)]" />
              <h3 className="mt-3 font-heading text-base font-bold text-[var(--text)]">
                Nicio candidatură găsită
              </h3>
              <p className="mt-1 text-xs text-[var(--text-muted)] sm:text-sm">
                {applications.length === 0
                  ? 'Când candidații aplică la anunțurile tale de angajare, CV-urile lor vor apărea aici.'
                  : 'Nu există candidați pentru filtrele selectate.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredApplications.map((app) => {
                const meta = JOB_APPLICATION_STATUS_META[app.status];
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => void handleOpenCandidate(app)}
                    className="flex w-full flex-col justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition hover:border-[var(--primary)]/50 hover:shadow-sm sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-heading text-sm font-extrabold text-[var(--text)] sm:text-base">
                          {app.applicantSnapshot.fullName}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeCls}`}
                        >
                          {meta.employerLabel}
                        </span>
                        {app.attachOriginalPdf && app.cvPdfKey && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            <FileText className="h-3 w-3" />
                            PDF atașat
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-[var(--primary)]">
                        {app.applicantSnapshot.desiredTitle || 'Candidat'} · pentru{' '}
                        <span className="text-[var(--text)]">{app.jobTitle}</span>
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
                        {(app.applicantSnapshot.city || app.applicantSnapshot.county) && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" />
                            {app.applicantSnapshot.city}
                            {app.applicantSnapshot.county &&
                            app.applicantSnapshot.county !== app.applicantSnapshot.city
                              ? `, ${app.applicantSnapshot.county}`
                              : ''}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          Aplicat: {formatRoDate(app.createdAt)}
                        </span>
                        {app.applicantSnapshot.experience?.length > 0 && (
                          <span>
                            {app.applicantSnapshot.experience.length} experiențe
                          </span>
                        )}
                      </div>
                    </div>

                    <span className="inline-flex shrink-0 items-center gap-1 self-start rounded-xl bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-bold text-[var(--text)] sm:self-center">
                      Deschide CV →
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Candidate Detail Modal */}
      {selectedApp && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setSelectedApp(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:rounded-3xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-heading text-lg font-extrabold text-[var(--text)] sm:text-xl">
                    {selectedApp.applicantSnapshot.fullName}
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      JOB_APPLICATION_STATUS_META[selectedApp.status].badgeCls
                    }`}
                  >
                    {JOB_APPLICATION_STATUS_META[selectedApp.status].employerLabel}
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-semibold text-[var(--primary)] sm:text-sm">
                  {selectedApp.applicantSnapshot.desiredTitle || 'Profil candidat'} · Aplicat la{' '}
                  {selectedApp.jobTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--text)]"
                aria-label="Închide"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Contact & quick actions */}
            <div className="mt-4 flex flex-wrap gap-2">
              {selectedApp.applicantSnapshot.phone && (
                <a
                  href={`tel:${selectedApp.applicantSnapshot.phone}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
                >
                  <Phone className="h-3.5 w-3.5" />
                  Sună ({selectedApp.applicantSnapshot.phone})
                </a>
              )}
              <button
                type="button"
                onClick={() => handleStartChat(selectedApp)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)]"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Mesaj în chat
              </button>
              {selectedApp.attachOriginalPdf && selectedApp.cvPdfKey && (
                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={() => void handleDownloadOriginalPdf(selectedApp)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 py-2 text-xs font-bold text-[var(--text)] hover:border-[var(--primary)] disabled:opacity-60"
                >
                  {downloadingPdf ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Descarcă CV PDF (original)
                </button>
              )}
              <button
                type="button"
                disabled={exportingPdf}
                onClick={() => void handleExportZoonaPdf(selectedApp)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 py-2 text-xs font-bold text-[var(--text)] hover:border-[var(--primary)] disabled:opacity-60"
              >
                {exportingPdf ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileText className="h-3.5 w-3.5" />
                )}
                Exportă CV Zoona PDF
              </button>
            </div>

            {/* Status & Notes */}
            <div className="mt-4 grid grid-cols-1 gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] p-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--text)]">
                  Status candidatură
                </label>
                <select
                  disabled={updatingStatus}
                  value={selectedApp.status}
                  onChange={(e) =>
                    void handleStatusChange(e.target.value as JobApplicationStatus)
                  }
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text)] outline-none focus:border-[var(--primary)] sm:text-sm"
                >
                  {(Object.keys(JOB_APPLICATION_STATUS_META) as JobApplicationStatus[]).map(
                    (st) => (
                      <option key={st} value={st}>
                        {JOB_APPLICATION_STATUS_META[st].employerLabel}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--text)]">
                  Notițe interne (vizibile doar firmei)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    placeholder="Ex: Programat interviu joi ora 11:00"
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--primary)]"
                  />
                  <button
                    type="button"
                    disabled={savingNotes}
                    onClick={() => void handleSaveNotes()}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[var(--primary)] px-3 py-2 text-xs font-bold text-white disabled:opacity-60"
                  >
                    {savingNotes ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    Salvează
                  </button>
                </div>
              </div>
            </div>

            {/* Cover note */}
            {selectedApp.coverNote && (
              <div className="mt-4 rounded-2xl border border-blue-200 bg-blue-50/60 p-3.5 dark:border-blue-900/50 dark:bg-blue-950/30">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--primary)]">
                  Mesaj de prezentare de la candidat
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text)] sm:text-sm">
                  {selectedApp.coverNote}
                </p>
              </div>
            )}

            {/* Applicant snapshot */}
            <div className="mt-4 space-y-4 text-xs sm:text-sm">
              <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[var(--text-muted)]">
                {selectedApp.applicantSnapshot.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5" />
                    {selectedApp.applicantSnapshot.email}
                  </span>
                )}
                {(selectedApp.applicantSnapshot.city ||
                  selectedApp.applicantSnapshot.county) && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {selectedApp.applicantSnapshot.city}
                    {selectedApp.applicantSnapshot.county &&
                    selectedApp.applicantSnapshot.county !== selectedApp.applicantSnapshot.city
                      ? `, ${selectedApp.applicantSnapshot.county}`
                      : ''}
                  </span>
                )}
                {selectedApp.applicantSnapshot.availability && (
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Disponibilitate: {selectedApp.applicantSnapshot.availability}
                  </span>
                )}
                {selectedApp.applicantSnapshot.expectedSalary && (
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--text)]">
                    Salariu dorit: {selectedApp.applicantSnapshot.expectedSalary}
                  </span>
                )}
              </div>

              {selectedApp.applicantSnapshot.summary && (
                <div>
                  <h4 className="font-heading text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                    Despre candidat
                  </h4>
                  <p className="mt-1 whitespace-pre-line leading-relaxed text-[var(--text)]">
                    {selectedApp.applicantSnapshot.summary}
                  </p>
                </div>
              )}

              {selectedApp.applicantSnapshot.experience?.length > 0 && (
                <div>
                  <h4 className="font-heading text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                    Experiență profesională
                  </h4>
                  <div className="mt-2 space-y-2.5">
                    {selectedApp.applicantSnapshot.experience.map((exp) => (
                      <div
                        key={exp.id}
                        className="rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-3"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="font-bold text-[var(--text)]">
                            {exp.role}{' '}
                            <span className="font-normal text-[var(--text-muted)]">
                              la {exp.company}
                            </span>
                          </p>
                          <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                            {exp.startDate} – {exp.current ? 'Prezent' : exp.endDate || '—'}
                          </span>
                        </div>
                        {exp.city && (
                          <p className="text-[11px] text-[var(--text-muted)]">{exp.city}</p>
                        )}
                        {exp.description && (
                          <p className="mt-1 whitespace-pre-line text-xs text-[var(--text)]">
                            {exp.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedApp.applicantSnapshot.education?.length > 0 && (
                <div>
                  <h4 className="font-heading text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                    Educație & cursuri
                  </h4>
                  <div className="mt-2 space-y-2">
                    {selectedApp.applicantSnapshot.education.map((edu) => (
                      <div
                        key={edu.id}
                        className="rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-3"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="font-bold text-[var(--text)]">{edu.degree}</p>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {edu.period}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)]">{edu.institution}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {selectedApp.applicantSnapshot.languages &&
                  selectedApp.applicantSnapshot.languages.length > 0 && (
                    <div className="rounded-xl border border-[var(--border)] p-3">
                      <h4 className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                        Limbi străine
                      </h4>
                      <ul className="mt-1.5 space-y-1 text-xs text-[var(--text)]">
                        {selectedApp.applicantSnapshot.languages.map((l) => (
                          <li key={l.id}>
                            <span className="font-semibold">{l.language}</span> — {l.level}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                {selectedApp.applicantSnapshot.drivingLicenses &&
                  selectedApp.applicantSnapshot.drivingLicenses.length > 0 && (
                    <div className="rounded-xl border border-[var(--border)] p-3">
                      <h4 className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                        Permis de conducere
                      </h4>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {selectedApp.applicantSnapshot.drivingLicenses.map((cat) => (
                          <span
                            key={cat}
                            className="rounded-lg bg-[var(--primary-soft)] px-2 py-0.5 text-xs font-bold text-[var(--primary)]"
                          >
                            Cat. {cat}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
              </div>

              {selectedApp.applicantSnapshot.skills &&
                selectedApp.applicantSnapshot.skills.length > 0 && (
                  <div>
                    <h4 className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                      Competențe & unelte
                    </h4>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {selectedApp.applicantSnapshot.skills.map((skill, idx) => (
                        <span
                          key={`${skill}-${idx}`}
                          className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text)]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

              {selectedApp.applicantSnapshot.certifications &&
                selectedApp.applicantSnapshot.certifications.length > 0 && (
                  <div>
                    <h4 className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                      Atestate & certificări
                    </h4>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {selectedApp.applicantSnapshot.certifications.map((cert, idx) => (
                        <span
                          key={`${cert}-${idx}`}
                          className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                        >
                          <Sparkles className="h-3 w-3" />
                          {cert}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

              {selectedApp.applicantSnapshot.links &&
                selectedApp.applicantSnapshot.links.length > 0 && (
                  <div>
                    <h4 className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                      Portofoliu / Linkuri
                    </h4>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {selectedApp.applicantSnapshot.links.map((link, idx) => (
                        <a
                          key={`${link}-${idx}`}
                          href={link.startsWith('http') ? link : `https://${link}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" />
                          {link}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
