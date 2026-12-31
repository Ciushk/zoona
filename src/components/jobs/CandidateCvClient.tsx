'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Briefcase,
  Check,
  Eye,
  FileText,
  GraduationCap,
  Loader2,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useMarketplace } from '@/components/MarketplaceProvider';
import { CV_VISIBILITY_TOGGLE_LEGAL } from '@/content/legal/joburi-aplicare';
import { auth } from '@/lib/firebase';
import { emitJobDockState, onJobDockAction } from '@/lib/jobs-dock-bridge';
import {
  JOB_AVAILABILITY_OPTIONS,
  JOB_DRIVING_OPTIONS,
  computeCvCompletion,
  type CandidateCV,
  type CvEducationItem,
  type CvExperienceItem,
  type CvLanguageItem,
} from '@/lib/jobs-types';
import { fetchCandidateCv, saveCandidateCv } from '@/lib/jobs-v2-service';

function makeEmptyCv(uid: string, name?: string, email?: string, phone?: string, city?: string): CandidateCV {
  const now = new Date().toISOString();
  return {
    uid,
    personal: {
      fullName: name || '',
      title: '',
      phone: phone || '',
      email: email || '',
      city: city && city !== 'Toată țara' ? city : '',
      county: '',
      availability: 'Imediat',
    },
    summary: '',
    experience: [],
    education: [],
    skills: [],
    languages: [],
    drivingLicenses: [],
    pdfKey: null,
    pdfName: null,
    visibleToEmployers: false, // REGULĂ GDPR: implicit DEZACTIVAT
    lastLoginAt: now,
    completionPercent: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function CandidateCvClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnToJob = searchParams.get('returnToJob') || '';
  const focusPdf = searchParams.get('focus') === 'pdf';

  const { currentUser, selectedCity, openAuthModal } = useMarketplace();
  const [cv, setCv] = useState<CandidateCV | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);

  const [newSkill, setNewSkill] = useState('');
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const pdfSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!currentUser?.id) {
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    fetchCandidateCv(currentUser.id)
      .then((loaded) => {
        if (!alive) return;
        setCv(
          loaded ||
            makeEmptyCv(
              currentUser.id,
              currentUser.name,
              currentUser.email,
              currentUser.phone,
              selectedCity
            )
        );
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [currentUser?.id, currentUser?.name, currentUser?.email, currentUser?.phone, selectedCity]);

  useEffect(() => {
    if (!loading && focusPdf && pdfSectionRef.current) {
      pdfSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [loading, focusPdf]);

  const handleSave = useCallback(async () => {
    if (!cv || !currentUser?.id || saving) return;
    if (!cv.personal.fullName.trim()) {
      setErrorMsg('Te rugăm să completezi numele complet.');
      return;
    }
    if (!cv.personal.phone.trim() && !cv.personal.email.trim()) {
      setErrorMsg('Adaugă cel puțin un telefon sau un email de contact.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      const saved = await saveCandidateCv(cv);
      setCv(saved);
      setSavedNotice(true);
      if (returnToJob) {
        router.push('/joburi/' + encodeURIComponent(returnToJob) + '?apply=1');
        return;
      }
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Nu am putut salva CV-ul.');
    } finally {
      setSaving(false);
    }
  }, [cv, currentUser?.id, returnToJob, router, saving]);

  // Contextual bottom bar when returning to a job (section 13.1)
  useEffect(() => {
    if (!returnToJob) return;
    emitJobDockState({
      mode: 'cv_return',
      backHref: '/joburi/' + encodeURIComponent(returnToJob),
      primaryLabel: saving ? 'Se salvează...' : 'Salvează și revino la job',
      primaryLoading: saving,
    });
  }, [returnToJob, saving]);

  useEffect(() => {
    if (!returnToJob) return;
    return onJobDockAction((action) => {
      if (action === 'back') router.push('/joburi/' + encodeURIComponent(returnToJob));
      if (action === 'primary') handleSave();
    });
  }, [returnToJob, router, handleSave]);

  const handlePdfUpload = async (file: File) => {
    setPdfError('');
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setPdfError('Sunt acceptate doar fișiere PDF.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPdfError('Fișierul PDF nu poate depăși 5 MB.');
      return;
    }
    const token = await auth?.currentUser?.getIdToken().catch(() => null);
    if (!token) {
      setPdfError('Sesiunea a expirat. Te rugăm să te reconectezi.');
      return;
    }
    setUploadingPdf(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/jobs/cv-upload', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setPdfError(data.error || 'Eroare la încărcarea PDF-ului.');
        return;
      }
      setCv((prev) => (prev ? { ...prev, pdfKey: data.key, pdfName: data.name } : prev));
    } catch {
      setPdfError('Eroare de rețea la încărcarea PDF-ului.');
    } finally {
      setUploadingPdf(false);
    }
  };

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 text-center">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <FileText className="mx-auto h-10 w-10 text-[#2563EB]" />
          <h1 className="mt-3 font-heading text-2xl font-extrabold text-[var(--text)]">
            CV-ul meu
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Conectează-te pentru a-ți crea CV-ul din profil și a aplica dintr-o atingere pe Zoona Joburi.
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

  if (loading || !cv) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <div className="h-64 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
      </div>
    );
  }

  const completion = computeCvCompletion(cv);

  const addExperience = () => {
    const item: CvExperienceItem = {
      id: 'exp_' + Date.now(),
      role: '',
      company: '',
      city: cv.personal.city || '',
      startDate: '',
      endDate: '',
      current: false,
      description: '',
    };
    setCv({ ...cv, experience: [...cv.experience, item] });
  };

  const addEducation = () => {
    const item: CvEducationItem = {
      id: 'edu_' + Date.now(),
      institution: '',
      degree: '',
      period: '',
    };
    setCv({ ...cv, education: [...cv.education, item] });
  };

  const addLanguage = () => {
    const item: CvLanguageItem = {
      id: 'lang_' + Date.now(),
      language: '',
      level: 'Mediu B1–B2',
    };
    setCv({ ...cv, languages: [...cv.languages, item] });
  };

  const addSkill = () => {
    const clean = newSkill.trim();
    if (!clean) return;
    if (!cv.skills.includes(clean)) {
      setCv({ ...cv, skills: [...cv.skills, clean] });
    }
    setNewSkill('');
  };

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 pb-16 pt-4 sm:px-6 lg:pt-6">
      {/* Return-to-job banner */}
      {returnToJob && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2563EB]/30 bg-[#EFF6FF] px-4 py-3 text-sm text-[#1E3A8A] dark:border-[#60A5FA]/30 dark:bg-[#1E3A8A]/35 dark:text-[#DBEAFE]">
          <span>După ce salvezi CV-ul, te aducem automat înapoi la job ca să trimiți aplicarea.</span>
          <Link
            href={'/joburi/' + encodeURIComponent(returnToJob)}
            className="inline-flex items-center gap-1 font-bold text-[#2563EB] underline dark:text-[#60A5FA]"
          >
            <ArrowLeft className="h-4 w-4" /> Înapoi la job
          </Link>
        </div>
      )}

      {/* Single H1 „CV-ul meu” (Design correction #2: appears only once on mobile!) */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-[26px] font-extrabold text-[var(--text)] lg:text-[32px]">
            CV-ul meu
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-muted)]">
            Completezi o singură dată și aplici rapid la orice job prin Zoona.
          </p>
        </div>
        <div className="hidden items-center gap-2 lg:flex">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-muted)]"
          >
            <Eye className="h-4 w-4" />
            <span>Previzualizează</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2563EB] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>{returnToJob ? 'Salvează și revino la job' : 'Salvează CV-ul'}</span>
          </button>
        </div>
      </div>

      {/* Desktop 3-column layout: left profile menu | center form | right completion + PDF + visibility */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)_320px]">
        {/* Left Nav (Desktop) */}
        <aside className="hidden lg:block">
          <nav aria-label="Meniu profil job" className="sticky top-20 space-y-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2">
            <Link
              href="/cont/cv"
              className="flex min-h-[44px] items-center gap-2.5 rounded-xl bg-[var(--primary-soft)] px-3 text-sm font-bold text-[var(--primary)]"
            >
              <FileText className="h-4 w-4" /> CV-ul meu
            </Link>
            <Link
              href="/cont/job"
              className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-sm font-semibold text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
            >
              <Briefcase className="h-4 w-4" /> Aplicări &amp; Salvate
            </Link>
            <Link
              href="/mesaje?tab=joburi"
              className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-sm font-semibold text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
            >
              <User className="h-4 w-4" /> Mesaje Joburi
            </Link>
            <Link
              href="/cont"
              className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-sm font-semibold text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
            >
              <ArrowLeft className="h-4 w-4" /> Cont general
            </Link>
          </nav>
        </aside>

        {/* Center Form */}
        <div className="space-y-5">
          {/* Mobile Completion Bar */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 lg:hidden">
            <div className="flex items-center justify-between text-sm font-bold text-[var(--text)]">
              <span>CV completat {completion.percent}%</span>
              <span className="text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                {completion.percent === 100 ? 'Complet' : completion.missing.length + ' rămase'}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface-muted)]">
              <div
                className="h-full rounded-full bg-[#2563EB] transition-all"
                style={{ width: completion.percent + '%' }}
              />
            </div>
            {completion.missing.length > 0 && (
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                Mai lipsește: {completion.missing.slice(0, 3).join(', ')}
              </p>
            )}
          </div>

          {errorMsg && (
            <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
              {errorMsg}
            </div>
          )}

          {savedNotice && (
            <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
              <Check className="h-4 w-4" /> CV-ul tău a fost salvat!
            </div>
          )}

          {/* 1. Date personale */}
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-[var(--text)]">
              <User className="h-5 w-5 text-[#2563EB] dark:text-[#60A5FA]" />
              Date personale
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
                  Nume complet *
                </label>
                <input
                  type="text"
                  value={cv.personal.fullName}
                  onChange={(e) =>
                    setCv({ ...cv, personal: { ...cv.personal, fullName: e.target.value } })
                  }
                  placeholder="ex. Ion Popescu"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
                  Titlu profesional / Meserie
                </label>
                <input
                  type="text"
                  value={cv.personal.title}
                  onChange={(e) =>
                    setCv({ ...cv, personal: { ...cv.personal, title: e.target.value } })
                  }
                  placeholder="ex. Electrician autorizat ANRE"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
                  Telefon
                </label>
                <input
                  type="tel"
                  value={cv.personal.phone}
                  onChange={(e) =>
                    setCv({ ...cv, personal: { ...cv.personal, phone: e.target.value } })
                  }
                  placeholder="07xx xxx xxx"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
                  Email
                </label>
                <input
                  type="email"
                  value={cv.personal.email}
                  onChange={(e) =>
                    setCv({ ...cv, personal: { ...cv.personal, email: e.target.value } })
                  }
                  placeholder="nume@exemplu.ro"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
                  Oraș
                </label>
                <input
                  type="text"
                  value={cv.personal.city}
                  onChange={(e) =>
                    setCv({ ...cv, personal: { ...cv.personal, city: e.target.value } })
                  }
                  placeholder="ex. Constanța"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
                  Disponibil din
                </label>
                <select
                  value={cv.personal.availability}
                  onChange={(e) =>
                    setCv({
                      ...cv,
                      personal: {
                        ...cv.personal,
                        availability: e.target.value as CandidateCV['personal']['availability'],
                      },
                    })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)] focus:border-[#2563EB] focus:outline-none"
                >
                  {JOB_AVAILABILITY_OPTIONS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* 2. Experiență */}
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-[var(--text)]">
                <Briefcase className="h-5 w-5 text-[#2563EB] dark:text-[#60A5FA]" />
                Experiență profesională
              </h2>
              <button
                type="button"
                onClick={addExperience}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--primary-soft)] px-3 text-xs font-bold text-[var(--primary)]"
              >
                <Plus className="h-4 w-4" /> Adaugă
              </button>
            </div>

            {cv.experience.length === 0 ? (
              <p className="mt-3 text-sm text-[var(--text-muted)]">
                Nu ai adăugat încă locuri de muncă anterioare.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {cv.experience.map((item, idx) => (
                  <div key={item.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--text-muted)]">
                        Experiență #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCv({
                            ...cv,
                            experience: cv.experience.filter((e) => e.id !== item.id),
                          })
                        }
                        aria-label="Șterge experiența"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        placeholder="Post / Funcție"
                        value={item.role}
                        onChange={(e) => {
                          const next = [...cv.experience];
                          next[idx] = { ...item, role: e.target.value };
                          setCv({ ...cv, experience: next });
                        }}
                        className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                      />
                      <input
                        type="text"
                        placeholder="Firmă / Angajator"
                        value={item.company}
                        onChange={(e) => {
                          const next = [...cv.experience];
                          next[idx] = { ...item, company: e.target.value };
                          setCv({ ...cv, experience: next });
                        }}
                        className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                      />
                      <input
                        type="text"
                        placeholder="Perioadă (ex. 2021 – Prezent)"
                        value={item.startDate}
                        onChange={(e) => {
                          const next = [...cv.experience];
                          next[idx] = { ...item, startDate: e.target.value };
                          setCv({ ...cv, experience: next });
                        }}
                        className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                      />
                      <input
                        type="text"
                        placeholder="Oraș (opțional)"
                        value={item.city || ''}
                        onChange={(e) => {
                          const next = [...cv.experience];
                          next[idx] = { ...item, city: e.target.value };
                          setCv({ ...cv, experience: next });
                        }}
                        className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 3. Studii */}
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-[var(--text)]">
                <GraduationCap className="h-5 w-5 text-[#2563EB] dark:text-[#60A5FA]" />
                Studii și cursuri
              </h2>
              <button
                type="button"
                onClick={addEducation}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--primary-soft)] px-3 text-xs font-bold text-[var(--primary)]"
              >
                <Plus className="h-4 w-4" /> Adaugă
              </button>
            </div>

            {cv.education.length === 0 ? (
              <p className="mt-3 text-sm text-[var(--text-muted)]">
                Adaugă liceul, facultatea sau cursurile de calificare.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {cv.education.map((edu, idx) => (
                  <div key={edu.id} className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3.5 sm:grid-cols-[1fr_1fr_130px_auto]">
                    <input
                      type="text"
                      placeholder="Instituție / Școală"
                      value={edu.institution}
                      onChange={(e) => {
                        const next = [...cv.education];
                        next[idx] = { ...edu, institution: e.target.value };
                        setCv({ ...cv, education: next });
                      }}
                      className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                    />
                    <input
                      type="text"
                      placeholder="Specializare / Diplomă"
                      value={edu.degree}
                      onChange={(e) => {
                        const next = [...cv.education];
                        next[idx] = { ...edu, degree: e.target.value };
                        setCv({ ...cv, education: next });
                      }}
                      className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                    />
                    <input
                      type="text"
                      placeholder="Ani (ex. 2016–2020)"
                      value={edu.period}
                      onChange={(e) => {
                        const next = [...cv.education];
                        next[idx] = { ...edu, period: e.target.value };
                        setCv({ ...cv, education: next });
                      }}
                      className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCv({ ...cv, education: cv.education.filter((x) => x.id !== edu.id) })
                      }
                      aria-label="Șterge studiile"
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 4. Competențe, Limbi, Permis */}
          <section className="space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div>
              <h2 className="font-heading text-lg font-bold text-[var(--text)]">Competențe</h2>
              <div className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  value={newSkill}
                  onChange={(e) => setNewSkill(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSkill();
                    }
                  }}
                  placeholder="ex. Tablouri electrice, ANRE, Stivuitor"
                  className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                />
                <button
                  type="button"
                  onClick={addSkill}
                  className="min-h-[44px] rounded-xl bg-[var(--primary-soft)] px-4 text-sm font-bold text-[var(--primary)]"
                >
                  Adaugă
                </button>
              </div>
              {cv.skills.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {cv.skills.map((s) => (
                    <span
                      key={s}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-semibold text-[var(--text)]"
                    >
                      {s}
                      <button
                        type="button"
                        onClick={() => setCv({ ...cv, skills: cv.skills.filter((x) => x !== s) })}
                        aria-label={'Elimină ' + s}
                        className="text-[var(--text-subtle)] hover:text-rose-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-[var(--border)] pt-4">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-lg font-bold text-[var(--text)]">Limbi străine</h2>
                <button
                  type="button"
                  onClick={addLanguage}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[var(--primary-soft)] px-3 text-xs font-bold text-[var(--primary)]"
                >
                  <Plus className="h-4 w-4" /> Adaugă
                </button>
              </div>
              <div className="mt-3 space-y-2">
                {cv.languages.map((lang, idx) => (
                  <div key={lang.id} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                    <input
                      type="text"
                      placeholder="Limbă (ex. Engleză)"
                      value={lang.language}
                      onChange={(e) => {
                        const next = [...cv.languages];
                        next[idx] = { ...lang, language: e.target.value };
                        setCv({ ...cv, languages: next });
                      }}
                      className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                    />
                    <select
                      value={lang.level}
                      onChange={(e) => {
                        const next = [...cv.languages];
                        next[idx] = {
                          ...lang,
                          level: e.target.value as CvLanguageItem['level'],
                        };
                        setCv({ ...cv, languages: next });
                      }}
                      className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                    >
                      <option value="Începător A1–A2">Începător A1–A2</option>
                      <option value="Mediu B1–B2">Mediu B1–B2</option>
                      <option value="Avansat C1–C2">Avansat C1–C2</option>
                      <option value="Nativ">Nativ</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setCv({
                          ...cv,
                          languages: cv.languages.filter((x) => x.id !== lang.id),
                        })
                      }
                      aria-label="Șterge limba"
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-[var(--border)] pt-4">
              <h2 className="font-heading text-lg font-bold text-[var(--text)]">
                Permis de conducere
              </h2>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {JOB_DRIVING_OPTIONS.filter((o) => o !== 'Nu este necesar').map((cat) => {
                  const active = cv.drivingLicenses.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        setCv({
                          ...cv,
                          drivingLicenses: active
                            ? cv.drivingLicenses.filter((c) => c !== cat)
                            : [...cv.drivingLicenses, cat],
                        })
                      }
                      className={
                        'min-h-[40px] rounded-full border px-3.5 text-sm font-semibold transition ' +
                        (active
                          ? 'border-[#2563EB] bg-[#2563EB] text-white'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]')
                      }
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Mobile Action Buttons */}
          <div className="flex flex-col gap-2.5 sm:flex-row lg:hidden">
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold text-[var(--text)]"
            >
              <Eye className="h-4 w-4" /> Previzualizează
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-sm font-bold text-white shadow-sm disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>{returnToJob ? 'Salvează și revino la job' : 'Salvează CV-ul'}</span>
            </button>
          </div>
        </div>

        {/* Right Column: Completion + PDF + Visibility Toggle (GDPR) */}
        <aside className="space-y-4">
          {/* Desktop Completion */}
          <div className="hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 lg:block">
            <div className="flex items-center justify-between text-sm font-bold text-[var(--text)]">
              <span>CV completat {completion.percent}%</span>
              <span className="text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                {completion.percent === 100 ? 'Excelent' : 'În curs'}
              </span>
            </div>
            <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-[var(--surface-muted)]">
              <div
                className="h-full rounded-full bg-[#2563EB] transition-all"
                style={{ width: completion.percent + '%' }}
              />
            </div>
            {completion.missing.length > 0 && (
              <p className="mt-2.5 text-xs text-[var(--text-muted)]">
                Mai lipsește: {completion.missing.join(', ')}
              </p>
            )}
          </div>

          {/* Optional CV PDF */}
          <div
            ref={pdfSectionRef}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <h2 className="font-heading text-base font-bold text-[var(--text)]">
              CV PDF opțional
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Dacă încarci un PDF (max. 5 MB), va fi trimis împreună cu CV-ul tău Zoona când aplici.
            </p>
            {cv.pdfName ? (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <FileText className="h-4 w-4 shrink-0 text-[#2563EB]" />
                  <span className="truncate text-sm font-semibold text-[var(--text)]">
                    {cv.pdfName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCv({ ...cv, pdfKey: null, pdfName: null })}
                  aria-label="Elimină CV PDF"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <label className="mt-3 flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-muted)]/40 px-4 text-sm font-semibold text-[var(--text)] transition hover:border-[#2563EB]">
                {uploadingPdf ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4 text-[#2563EB]" />
                )}
                <span>{uploadingPdf ? 'Se încarcă...' : 'Încarcă CV PDF'}</span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="sr-only"
                  disabled={uploadingPdf}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handlePdfUpload(f);
                  }}
                />
              </label>
            )}
            {pdfError && <p className="mt-2 text-xs font-medium text-rose-600">{pdfError}</p>}
          </div>

          {/* Visibility Toggle (VERBATIM Legal text, defaults OFF) */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
                  <span className="text-sm font-bold text-[var(--text)]">
                    {CV_VISIBILITY_TOGGLE_LEGAL.label}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  {cv.visibleToEmployers
                    ? CV_VISIBILITY_TOGGLE_LEGAL.textOn
                    : CV_VISIBILITY_TOGGLE_LEGAL.textOff}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cv.visibleToEmployers}
                aria-label={CV_VISIBILITY_TOGGLE_LEGAL.label}
                onClick={() => setCv({ ...cv, visibleToEmployers: !cv.visibleToEmployers })}
                className={
                  'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition ' +
                  (cv.visibleToEmployers ? 'bg-[#2563EB]' : 'bg-slate-300 dark:bg-slate-700')
                }
              >
                <span
                  className={
                    'inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition ' +
                    (cv.visibleToEmployers ? 'translate-x-6' : 'translate-x-1')
                  }
                />
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Preview Modal */}
      {previewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Previzualizare CV"
          onClick={() => setPreviewOpen(false)}
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-[var(--border)] pb-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#6D28D9] dark:text-[#C4B5FD]">
                  Așa vede angajatorul CV-ul tău
                </span>
                <h2 className="mt-1 font-heading text-2xl font-extrabold text-[var(--text)]">
                  {cv.personal.fullName || 'Nume necompletat'}
                </h2>
                <p className="text-sm font-medium text-[var(--text-muted)]">
                  {cv.personal.title || 'Titlu profesional'}
                  {cv.personal.city ? ' · ' + cv.personal.city : ''} · Disponibil:{' '}
                  {cv.personal.availability}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                aria-label="Închide previzualizarea"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              <div className="flex flex-wrap gap-3 text-[var(--text-muted)]">
                {cv.personal.phone && <span>Tel: {cv.personal.phone}</span>}
                {cv.personal.email && <span>Email: {cv.personal.email}</span>}
                {cv.pdfName && <span>PDF atașat: {cv.pdfName}</span>}
              </div>

              {cv.experience.length > 0 && (
                <div>
                  <h3 className="font-bold text-[var(--text)]">Experiență</h3>
                  <ul className="mt-1.5 space-y-2">
                    {cv.experience.map((e) => (
                      <li key={e.id} className="rounded-xl bg-[var(--surface-muted)]/60 p-3">
                        <p className="font-semibold text-[var(--text)]">
                          {e.role} · {e.company}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {e.startDate}
                          {e.city ? ' · ' + e.city : ''}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {cv.education.length > 0 && (
                <div>
                  <h3 className="font-bold text-[var(--text)]">Studii</h3>
                  <ul className="mt-1.5 space-y-1.5">
                    {cv.education.map((edu) => (
                      <li key={edu.id}>
                        <span className="font-semibold text-[var(--text)]">{edu.degree}</span> —{' '}
                        {edu.institution} ({edu.period})
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {cv.skills.length > 0 && (
                <div>
                  <h3 className="font-bold text-[var(--text)]">Competențe</h3>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {cv.skills.map((s) => (
                      <span
                        key={s}
                        className="rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--text)]"
                      >
                        {s}
                      </span>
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
