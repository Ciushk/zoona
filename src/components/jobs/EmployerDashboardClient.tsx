'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Briefcase,
  Building2,
  Check,
  Edit3,
  MessageCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { useMarketplace } from '@/components/MarketplaceProvider';
import {
  JOB_APP_STATUS_META,
  formatBucharestDate,
  type JobAppStatus,
  type JobApplicationDoc,
  type JobCompany,
  type JobListing,
  type JobThread,
} from '@/lib/jobs-types';
import {
  fetchCompanyJobs,
  fetchEmployerApplications,
  fetchEmployerJobThreads,
  fetchJobCompany,
  saveJobCompany,
  updateApplicationStatus,
  updateJobStatus,
} from '@/lib/jobs-v2-service';

type DashTab = 'joburi' | 'candidati' | 'firma';
type JobSubTab = 'active' | 'draft' | 'expired';

export function EmployerDashboardClient() {
  const searchParams = useSearchParams();
  const { currentUser, openAuthModal } = useMarketplace();

  const initialTab = (searchParams.get('tab') as DashTab) || 'joburi';
  const [tab, setTab] = useState<DashTab>(
    initialTab === 'candidati' || initialTab === 'firma' ? initialTab : 'joburi'
  );
  const [jobSubTab, setJobSubTab] = useState<JobSubTab>('active');
  const [selectedJobFilter, setSelectedJobFilter] = useState(searchParams.get('jobId') || '');

  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [applications, setApplications] = useState<JobApplicationDoc[]>([]);
  const [threads, setThreads] = useState<JobThread[]>([]);
  const [company, setCompany] = useState<JobCompany | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingCompany, setSavingCompany] = useState(false);
  const [companySavedToast, setCompanySavedToast] = useState(false);

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'joburi' || t === 'candidati' || t === 'firma') setTab(t);
    const jid = searchParams.get('jobId');
    if (jid) setSelectedJobFilter(jid);
  }, [searchParams]);

  useEffect(() => {
    if (!currentUser?.id) {
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    Promise.all([
      fetchCompanyJobs(currentUser.id),
      fetchEmployerApplications(currentUser.id),
      fetchEmployerJobThreads(currentUser.id),
      fetchJobCompany(currentUser.id),
    ])
      .then(([j, a, t, c]) => {
        if (!alive) return;
        setJobs(j);
        setApplications(a);
        setThreads(t);
        setCompany(
          c || {
            id: currentUser.id,
            ownerUid: currentUser.id,
            name: currentUser.businessProfile?.companyName || currentUser.name || '',
            cui: currentUser.businessProfile?.cui || '',
            verifiedCui: currentUser.businessProfile?.verificationStatus === 'verified',
            logoUrl: '',
            description: '',
            website: '',
            city: '',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }
        );
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [currentUser?.id, currentUser?.businessProfile, currentUser?.name]);

  const countsByJob = useMemo(() => {
    const map = new Map<string, { candidates: number; unread: number }>();
    for (const app of applications) {
      const cur = map.get(app.jobId) || { candidates: 0, unread: 0 };
      cur.candidates += 1;
      map.set(app.jobId, cur);
    }
    for (const th of threads) {
      const cur = map.get(th.jobId) || { candidates: 0, unread: 0 };
      cur.unread += th.unreadEmployer || 0;
      map.set(th.jobId, cur);
    }
    return map;
  }, [applications, threads]);

  const filteredJobs = useMemo(() => {
    if (jobSubTab === 'active') return jobs.filter((j) => j.status === 'active');
    if (jobSubTab === 'draft') return jobs.filter((j) => j.status === 'draft');
    return jobs.filter((j) => j.status === 'expired' || j.status === 'closed');
  }, [jobs, jobSubTab]);

  const filteredApps = useMemo(() => {
    if (!selectedJobFilter) return applications;
    return applications.filter((a) => a.jobId === selectedJobFilter);
  }, [applications, selectedJobFilter]);

  const handleStatusChange = async (app: JobApplicationDoc, nextStatus: JobAppStatus) => {
    setApplications((prev) =>
      prev.map((a) => (a.id === app.id ? { ...a, status: nextStatus } : a))
    );
    await updateApplicationStatus(app.id, app.threadId, nextStatus).catch(() => {});
  };

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 text-center">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <Building2 className="mx-auto h-10 w-10 text-[#2563EB]" />
          <h1 className="mt-3 font-heading text-2xl font-extrabold text-[var(--text)]">
            Panou angajator
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Conectează-te pentru a gestiona joburile publicate și candidații.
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

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 pb-16 pt-4 sm:px-6 lg:pt-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-[26px] font-extrabold text-[var(--text)] lg:text-[32px]">
            Panou angajator
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-muted)]">
            {company?.name || currentUser.name}
            {company?.verifiedCui && ' · CUI verificat'}
          </p>
        </div>
        <Link
          href="/joburi/publica"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#C2410C] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#9A3412] dark:bg-[#FB923C] dark:text-[#0B1120]"
        >
          <Plus className="h-4 w-4" /> Publică job
        </Link>
      </div>

      {/* Main Tabs */}
      <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
        {[
          { id: 'joburi' as const, label: 'Joburile mele (' + jobs.length + ')', icon: Briefcase },
          { id: 'candidati' as const, label: 'Candidați (' + applications.length + ')', icon: Users },
          { id: 'firma' as const, label: 'Firma', icon: Building2 },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={
                'inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-bold transition ' +
                (active
                  ? 'border-[#2563EB] bg-[#2563EB] text-white'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-muted)]')
              }
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
          ))}
        </div>
      ) : tab === 'joburi' ? (
        <div>
          {/* Sub-tabs: Active · Ciorne · Expirate */}
          <div className="mb-4 flex gap-2">
            {(
              [
                { id: 'active' as const, label: 'Active' },
                { id: 'draft' as const, label: 'Ciorne' },
                { id: 'expired' as const, label: 'Expirate / Închise' },
              ]
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setJobSubTab(st.id)}
                className={
                  'min-h-[38px] rounded-xl px-3.5 text-xs font-bold transition ' +
                  (jobSubTab === st.id
                    ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                    : 'bg-[var(--surface-muted)] text-[var(--text-muted)]')
                }
              >
                {st.label}
              </button>
            ))}
          </div>

          {filteredJobs.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
              <Briefcase className="mx-auto h-10 w-10 text-[var(--text-subtle)]" />
              <h2 className="mt-3 font-heading text-lg font-bold text-[var(--text)]">
                Niciun job în această secțiune
              </h2>
              <Link
                href="/joburi/publica"
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2563EB] px-5 text-sm font-bold text-white"
              >
                <Plus className="h-4 w-4" /> Publică un job gratuit
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredJobs.map((job) => {
                const stat = countsByJob.get(job.id) || { candidates: 0, unread: 0 };
                return (
                  <div
                    key={job.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center sm:p-5"
                  >
                    <div className="min-w-0">
                      <Link
                        href={'/joburi/' + job.id}
                        className="font-heading text-lg font-bold text-[var(--text)] hover:text-[#2563EB]"
                      >
                        {job.title}
                      </Link>
                      <p className="mt-0.5 text-sm text-[var(--text-muted)]">
                        {job.city} · Expiră {formatBucharestDate(job.expiresAt)}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold">
                        <span className="rounded-full bg-[#F5F3FF] px-2.5 py-1 text-[#6D28D9] dark:bg-[#2E1065] dark:text-[#C4B5FD]">
                          {stat.candidates} candidați
                        </span>
                        {stat.unread > 0 && (
                          <span className="rounded-full bg-[#2563EB] px-2.5 py-1 text-white">
                            {stat.unread} necitite
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={'/joburi/publica?edit=' + job.id}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] px-3.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-muted)]"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Editează
                      </Link>
                      {job.status === 'active' ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await updateJobStatus(job.id, 'closed');
                            setJobs((prev) =>
                              prev.map((x) => (x.id === job.id ? { ...x, status: 'closed' } : x))
                            );
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-300 px-3.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Închide
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            await updateJobStatus(job.id, 'active');
                            setJobs((prev) =>
                              prev.map((x) => (x.id === job.id ? { ...x, status: 'active' } : x))
                            );
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 text-xs font-bold text-white"
                        >
                          <RefreshCw className="h-3.5 w-3.5" /> Republică
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : tab === 'candidati' ? (
        <div>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <select
              value={selectedJobFilter}
              onChange={(e) => setSelectedJobFilter(e.target.value)}
              aria-label="Filtrează candidații după job"
              className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm font-semibold text-[var(--text)]"
            >
              <option value="">Toate joburile ({applications.length})</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
          </div>

          {filteredApps.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
              <Users className="mx-auto h-10 w-10 text-[var(--text-subtle)]" />
              <p className="mt-3 text-sm text-[var(--text-muted)]">
                Încă nu ai aplicări primite pentru selecția curentă.
              </p>
            </div>
          ) : (
            /* Desktop 4-column board: Noi (Trimisă) · Văzute · În discuție · Respinse */
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
              {(
                [
                  { status: 'trimisa' as const, title: 'Noi' },
                  { status: 'vazuta' as const, title: 'Văzute' },
                  { status: 'in_discutie' as const, title: 'În discuție' },
                  { status: 'respinsa' as const, title: 'Respinse' },
                ]
              ).map((col) => {
                const colApps = filteredApps.filter((a) => a.status === col.status);
                return (
                  <div
                    key={col.status}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3.5"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="text-sm font-extrabold text-[var(--text)]">{col.title}</h2>
                      <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-xs font-bold text-[var(--text-muted)]">
                        {colApps.length}
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      {colApps.map((app) => (
                        <div
                          key={app.id}
                          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-2xs"
                        >
                          <p className="font-bold text-[var(--text)]">
                            {app.cvSnapshot.personal.fullName}
                          </p>
                          <p className="text-xs text-[var(--text-muted)]">
                            {app.cvSnapshot.personal.title || 'Candidat'}
                          </p>
                          <p className="mt-1 text-xs font-medium text-[#6D28D9] dark:text-[#C4B5FD]">
                            {app.jobTitle}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            <Link
                              href={'/mesaje?tab=joburi&thread=' + app.threadId}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 text-xs font-bold text-white"
                            >
                              <MessageCircle className="h-3.5 w-3.5" /> Mesaje
                            </Link>
                            {app.status !== 'in_discutie' && (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(app, 'in_discutie')}
                                className="min-h-[36px] rounded-lg border border-[var(--border)] px-2.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-muted)]"
                              >
                                În discuție
                              </button>
                            )}
                            {app.status !== 'respinsa' && (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(app, 'respinsa')}
                                className="min-h-[36px] rounded-lg border border-[var(--border)] px-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              >
                                Respinge
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Tab: Firma */
        company && (
          <div className="max-w-2xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-bold text-[var(--text)]">Profilul firmei</h2>
              {company.verifiedCui && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-bold text-[#2563EB] dark:bg-[#1E3A8A]/40 dark:text-[#60A5FA]">
                  <ShieldCheck className="h-4 w-4" /> CUI {company.cui} verificat
                </span>
              )}
            </div>

            {companySavedToast && (
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                <Check className="h-4 w-4" /> Datele firmei au fost salvate.
              </div>
            )}

            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
                  Denumire firmă
                </label>
                <input
                  type="text"
                  value={company.name}
                  onChange={(e) => setCompany({ ...company, name: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
                  Oraș sediu
                </label>
                <input
                  type="text"
                  value={company.city || ''}
                  onChange={(e) => setCompany({ ...company, city: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
                  Website firmă (opțional)
                </label>
                <input
                  type="url"
                  value={company.website || ''}
                  onChange={(e) => setCompany({ ...company, website: e.target.value })}
                  placeholder="https://firma-ta.ro"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
                  Descriere firmă
                </label>
                <textarea
                  rows={4}
                  value={company.description || ''}
                  onChange={(e) => setCompany({ ...company, description: e.target.value })}
                  placeholder="Domeniul de activitate, echipa și cultura firmei..."
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-base text-[var(--text)]"
                />
              </div>
              <button
                type="button"
                disabled={savingCompany}
                onClick={async () => {
                  setSavingCompany(true);
                  try {
                    await saveJobCompany({ ...company, updatedAt: new Date().toISOString() });
                    setCompanySavedToast(true);
                    setTimeout(() => setCompanySavedToast(false), 3000);
                  } finally {
                    setSavingCompany(false);
                  }
                }}
                className="min-h-[48px] rounded-xl bg-[#2563EB] px-6 text-sm font-bold text-white transition hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {savingCompany ? 'Se salvează...' : 'Salvează profilul firmei'}
              </button>
            </div>
          </div>
        )
      )}
    </div>
  );
}
