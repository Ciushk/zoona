'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Download,
  FileText,
  GraduationCap,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { exportJobProfileToPdf } from '@/lib/cv-pdf-export';
import { auth } from '@/lib/firebase';
import { deleteJobProfile, saveJobProfile } from '@/lib/jobs-service';
import { ROMANIAN_COUNTIES } from '@/lib/locations';
import type {
  JobEducationItem,
  JobExperienceItem,
  JobLanguageItem,
  JobProfile,
} from '@/lib/types';
import { LocationCombobox, useCountyCities } from './LocationCombobox';
import { useMarketplace } from './MarketplaceProvider';

type OptionalSectionKey =
  | 'languages'
  | 'skills'
  | 'drivingLicenses'
  | 'certifications'
  | 'links'
  | 'availability';

const OPTIONAL_SECTION_LABELS: Record<OptionalSectionKey, string> = {
  languages: 'Limbi străine',
  skills: 'Competențe & unelte',
  drivingLicenses: 'Permis de conducere',
  certifications: 'Atestate & certificări',
  links: 'Portofoliu / Linkuri',
  availability: 'Disponibilitate & Așteptări salariale',
};

function MissingBadge({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span className="ml-1.5 inline-flex items-center rounded-md bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-800 dark:bg-orange-950/80 dark:text-orange-300">
      De completat
    </span>
  );
}

const DRIVING_CODES = ['A', 'B', 'C', 'CE', 'D', 'Tr'];

interface JobProfileEditorProps {
  profile: JobProfile;
  initialMissingFields?: string[];
  onSaved: (saved: JobProfile) => void;
  onDeleted: () => void;
  onReplacePdf: (file: File) => Promise<void>;
}

export function JobProfileEditor({
  profile: initialProfile,
  initialMissingFields = [],
  onSaved,
  onDeleted,
  onReplacePdf,
}: JobProfileEditorProps) {
  const { showToast } = useMarketplace();
  const [form, setForm] = useState<JobProfile>(initialProfile);
  const [missingFields, setMissingFields] = useState<string[]>(initialMissingFields);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [replacingPdf, setReplacingPdf] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);

  const [skillInput, setSkillInput] = useState('');
  const [certInput, setCertInput] = useState('');
  const [linkInput, setLinkInput] = useState('');

  const [visibleSections, setVisibleSections] = useState<Record<OptionalSectionKey, boolean>>(
    () => ({
      languages: Boolean(initialProfile.languages && initialProfile.languages.length > 0),
      skills: Boolean(initialProfile.skills && initialProfile.skills.length > 0),
      drivingLicenses: Boolean(
        initialProfile.drivingLicenses && initialProfile.drivingLicenses.length > 0
      ),
      certifications: Boolean(
        initialProfile.certifications && initialProfile.certifications.length > 0
      ),
      links: Boolean(initialProfile.links && initialProfile.links.length > 0),
      availability: Boolean(initialProfile.availability || initialProfile.expectedSalary),
    })
  );

  const clearMissing = (field: string) => {
    setMissingFields((prev) => prev.filter((f) => f !== field));
  };

  const isMissing = (field: string) => missingFields.includes(field);

  const fieldCls = (field: string) =>
    `min-h-[42px] w-full rounded-xl border px-3 text-sm text-[var(--text)] transition focus:outline-none ${
      isMissing(field)
        ? 'border-orange-400 bg-orange-50/70 focus:border-orange-500 dark:border-orange-600 dark:bg-orange-950/30'
        : 'border-[var(--border)] bg-[var(--surface-muted)] focus:border-[var(--primary)] focus:bg-[var(--surface)]'
    }`;

  const { cities: citiesInCounty, loading: citiesLoading } = useCountyCities(form.county);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim() || !form.phone.trim() || !form.desiredTitle.trim()) {
      showToast('Completează numele, telefonul și titlul profesional dorit.');
      return;
    }

    setSaving(true);
    try {
      const cleaned: JobProfile = {
        ...form,
        missingOrUncertainFields: missingFields,
        updatedAt: new Date().toISOString(),
        createdAt: form.createdAt || new Date().toISOString(),
      };
      await saveJobProfile(cleaned);
      onSaved(cleaned);
      showToast('Profilul de job a fost salvat!');
    } catch {
      showToast('Nu am putut salva profilul de job.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      await exportJobProfileToPdf(form);
      showToast('CV-ul PDF a fost generat și descărcat!');
    } catch {
      showToast('Nu am putut genera PDF-ul.');
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadOriginalPdf = async () => {
    const token = await auth?.currentUser?.getIdToken().catch(() => null);
    if (!token) return;
    const res = await fetch('/api/jobs/cv-download?self=1', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = (await res.json()) as { url?: string; error?: string };
    if (res.ok && data.url) {
      window.open(data.url, '_blank', 'noopener,noreferrer');
    } else {
      showToast(data.error || 'PDF-ul original nu este disponibil.');
    }
  };

  const handleDeleteAll = async () => {
    setDeleting(true);
    try {
      await deleteJobProfile(form.uid);
      setConfirmDeleteOpen(false);
      onDeleted();
      showToast('CV-ul și datele de job au fost șterse.');
    } catch {
      showToast('Eroare la ștergerea profilului.');
    } finally {
      setDeleting(false);
    }
  };

  const addExperience = () => {
    clearMissing('experience');
    const item: JobExperienceItem = {
      id: `exp-${Date.now()}`,
      role: '',
      company: '',
      city: '',
      startDate: '',
      endDate: '',
      current: false,
      description: '',
    };
    setForm((prev) => ({ ...prev, experience: [...prev.experience, item] }));
  };

  const addEducation = () => {
    clearMissing('education');
    const item: JobEducationItem = {
      id: `edu-${Date.now()}`,
      institution: '',
      degree: '',
      period: '',
    };
    setForm((prev) => ({ ...prev, education: [...prev.education, item] }));
  };

  const addLanguage = () => {
    const item: JobLanguageItem = {
      id: `lang-${Date.now()}`,
      language: 'Engleză',
      level: 'Mediu B1–B2',
    };
    setForm((prev) => ({ ...prev, languages: [...(prev.languages || []), item] }));
  };

  const availableOptionalKeys = (Object.keys(OPTIONAL_SECTION_LABELS) as OptionalSectionKey[]).filter(
    (k) => !visibleSections[k]
  );

  return (
    <form onSubmit={handleSave} className="space-y-4">
      {/* Missing fields warning banner */}
      {missingFields.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-orange-300 bg-orange-50 p-3.5 text-xs text-orange-900 dark:border-orange-700 dark:bg-orange-950/50 dark:text-orange-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-orange-600 dark:text-orange-400" />
          <span>
            Am extras datele din CV-ul tău. Verifică și completează cele{' '}
            <strong>{missingFields.length} câmpuri marcate cu portocaliu</strong>.
          </span>
        </div>
      )}

      {/* Original PDF badge & quick actions */}
      {form.cvPdfName && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="h-4 w-4 shrink-0 text-[var(--primary)]" />
            <span className="truncate font-semibold text-[var(--text)]">
              CV PDF atașat: {form.cvPdfName}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {form.cvPdfKey && (
              <button
                type="button"
                onClick={() => void handleDownloadOriginalPdf()}
                className="font-bold text-[var(--primary)] hover:underline"
              >
                Descarcă originalul
              </button>
            )}
            <label className="cursor-pointer rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-1 font-bold text-[var(--text)] hover:border-[var(--primary)]">
              {replacingPdf ? 'Se procesează...' : 'Înlocuiește CV-ul PDF'}
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setReplacingPdf(true);
                  try {
                    await onReplacePdf(file);
                  } finally {
                    setReplacingPdf(false);
                  }
                }}
              />
            </label>
          </div>
        </div>
      )}

      <p className="text-[11px] leading-relaxed text-[var(--text-subtle)]">
        CV-ul tău (inclusiv PDF-ul atașat) este stocat securizat și este transmis exclusiv angajatorilor la care alegi să aplici, în calitate de operatori independenți. Detalii în{' '}
        <a href="/confidentialitate" className="font-semibold text-[var(--primary)] hover:underline">
          Politica de confidențialitate
        </a>
        .
      </p>

      {/* 1. Date personale & contact */}
      <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="font-heading text-sm font-extrabold text-[var(--text)]">
          1. Date personale & contact
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text)]">
              Nume complet *
              <MissingBadge show={isMissing('fullName')} />
            </label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => {
                clearMissing('fullName');
                setForm({ ...form, fullName: e.target.value });
              }}
              placeholder="ex. Andrei Ionescu"
              className={fieldCls('fullName')}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text)]">
              Titlu profesional dorit *
              <MissingBadge show={isMissing('desiredTitle')} />
            </label>
            <input
              type="text"
              required
              value={form.desiredTitle}
              onChange={(e) => {
                clearMissing('desiredTitle');
                setForm({ ...form, desiredTitle: e.target.value });
              }}
              placeholder="ex. Electrician autorizat / Șofer cat. B"
              className={fieldCls('desiredTitle')}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text)]">
              Email *
              <MissingBadge show={isMissing('email')} />
            </label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => {
                clearMissing('email');
                setForm({ ...form, email: e.target.value });
              }}
              className={fieldCls('email')}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text)]">
              Telefon *
              <MissingBadge show={isMissing('phone')} />
            </label>
            <input
              type="tel"
              required
              value={form.phone}
              onChange={(e) => {
                clearMissing('phone');
                setForm({ ...form, phone: e.target.value });
              }}
              placeholder="07xx xxx xxx"
              className={fieldCls('phone')}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text)]">
              Județ
            </label>
            <LocationCombobox
              title="Alege județul"
              value={form.county}
              placeholder="Alege județul..."
              searchPlaceholder="Caută județul..."
              options={ROMANIAN_COUNTIES.map((c) => ({ value: c, label: c }))}
              onChange={(val) => setForm({ ...form, county: val, city: '' })}
              triggerClassName={fieldCls('county')}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text)]">
              Oraș / Localitate
              <MissingBadge show={isMissing('city')} />
            </label>
            <LocationCombobox
              title={form.county ? `Alege orașul / satul (${form.county})` : 'Alege orașul / satul'}
              value={form.city}
              placeholder="Alege orașul / satul..."
              searchPlaceholder="Caută oraș, comună sau sat..."
              disabled={!form.county}
              loading={citiesLoading}
              options={citiesInCounty.map((c) => ({ value: c.name, label: c.name }))}
              onChange={(val) => {
                clearMissing('city');
                setForm({ ...form, city: val });
              }}
              triggerClassName={fieldCls('city')}
            />
          </div>
        </div>
      </section>

      {/* 2. Despre mine */}
      <section className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <label className="block font-heading text-sm font-extrabold text-[var(--text)]">
          2. Despre mine
          <MissingBadge show={isMissing('summary')} />
        </label>
        <textarea
          rows={3}
          value={form.summary}
          onChange={(e) => {
            clearMissing('summary');
            setForm({ ...form, summary: e.target.value });
          }}
          placeholder="Rezumat scurt (2–4 rânduri) despre experiența și punctele tale forte..."
          className={`w-full rounded-xl border px-3 py-2 text-sm text-[var(--text)] focus:outline-none ${
            isMissing('summary')
              ? 'border-orange-400 bg-orange-50/70 dark:border-orange-600 dark:bg-orange-950/30'
              : 'border-[var(--border)] bg-[var(--surface-muted)] focus:border-[var(--primary)]'
          }`}
        />
      </section>

      {/* 3. Experiență profesională */}
      <section
        className={`space-y-3 rounded-2xl border p-4 ${
          isMissing('experience')
            ? 'border-orange-400 bg-orange-50/40 dark:border-orange-700 dark:bg-orange-950/20'
            : 'border-[var(--border)] bg-[var(--surface)]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="inline-flex items-center gap-1.5 font-heading text-sm font-extrabold text-[var(--text)]">
            <Briefcase className="h-4 w-4 text-[var(--primary)]" />
            <span>3. Experiență profesională</span>
            <MissingBadge show={isMissing('experience')} />
          </h3>
          <button
            type="button"
            onClick={addExperience}
            className="inline-flex items-center gap-1 rounded-xl bg-[var(--primary-soft)] px-3 py-1.5 text-xs font-bold text-[var(--primary)] hover:bg-[var(--primary)] hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            Adaugă experiență
          </button>
        </div>

        {form.experience.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            Nu ai adăugat încă experiență profesională. Apasă „+ Adaugă experiență”.
          </p>
        ) : (
          <div className="space-y-3">
            {form.experience.map((exp, idx) => (
              <div
                key={exp.id}
                className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-subtle)]">
                    Experiență #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        experience: prev.experience.filter((x) => x.id !== exp.id),
                      }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--danger)] hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Șterge
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={exp.role}
                    onChange={(e) => {
                      clearMissing('experience');
                      setForm((prev) => ({
                        ...prev,
                        experience: prev.experience.map((x) =>
                          x.id === exp.id ? { ...x, role: e.target.value } : x
                        ),
                      }));
                    }}
                    placeholder="Funcție / Rol *"
                    className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)]"
                  />
                  <input
                    type="text"
                    value={exp.company}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        experience: prev.experience.map((x) =>
                          x.id === exp.id ? { ...x, company: e.target.value } : x
                        ),
                      }))
                    }
                    placeholder="Firmă / Angajator"
                    className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)]"
                  />
                  <input
                    type="text"
                    value={exp.city || ''}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        experience: prev.experience.map((x) =>
                          x.id === exp.id ? { ...x, city: e.target.value } : x
                        ),
                      }))
                    }
                    placeholder="Oraș"
                    className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={exp.startDate}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          experience: prev.experience.map((x) =>
                            x.id === exp.id ? { ...x, startDate: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Început (ex. 2021)"
                      className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text)]"
                    />
                    <input
                      type="text"
                      disabled={exp.current}
                      value={exp.current ? 'Prezent' : exp.endDate || ''}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          experience: prev.experience.map((x) =>
                            x.id === exp.id ? { ...x, endDate: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Sfârșit (ex. 2024)"
                      className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text)] disabled:opacity-60"
                    />
                  </div>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text)]">
                  <input
                    type="checkbox"
                    checked={Boolean(exp.current)}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        experience: prev.experience.map((x) =>
                          x.id === exp.id ? { ...x, current: e.target.checked } : x
                        ),
                      }))
                    }
                    className="h-4 w-4 accent-[var(--primary)]"
                  />
                  <span>Lucrez aici acum</span>
                </label>
                <textarea
                  rows={2}
                  value={exp.description || ''}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      experience: prev.experience.map((x) =>
                        x.id === exp.id ? { ...x, description: e.target.value } : x
                      ),
                    }))
                  }
                  placeholder="Descriere / Responsabilități principale..."
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)]"
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. Educație & cursuri */}
      <section
        className={`space-y-3 rounded-2xl border p-4 ${
          isMissing('education')
            ? 'border-orange-400 bg-orange-50/40 dark:border-orange-700 dark:bg-orange-950/20'
            : 'border-[var(--border)] bg-[var(--surface)]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="inline-flex items-center gap-1.5 font-heading text-sm font-extrabold text-[var(--text)]">
            <GraduationCap className="h-4 w-4 text-[var(--primary)]" />
            <span>4. Educație & cursuri</span>
            <MissingBadge show={isMissing('education')} />
          </h3>
          <button
            type="button"
            onClick={addEducation}
            className="inline-flex items-center gap-1 rounded-xl bg-[var(--primary-soft)] px-3 py-1.5 text-xs font-bold text-[var(--primary)] hover:bg-[var(--primary)] hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            Adaugă educație
          </button>
        </div>

        {form.education.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            Adaugă școala, liceul, facultatea sau cursurile absolvite.
          </p>
        ) : (
          <div className="space-y-2.5">
            {form.education.map((edu) => (
              <div
                key={edu.id}
                className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3 sm:grid-cols-[1fr_1fr_130px_auto]"
              >
                <input
                  type="text"
                  value={edu.institution}
                  onChange={(e) => {
                    clearMissing('education');
                    setForm((prev) => ({
                      ...prev,
                      education: prev.education.map((x) =>
                        x.id === edu.id ? { ...x, institution: e.target.value } : x
                      ),
                    }));
                  }}
                  placeholder="Instituție"
                  className="min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)]"
                />
                <input
                  type="text"
                  value={edu.degree}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      education: prev.education.map((x) =>
                        x.id === edu.id ? { ...x, degree: e.target.value } : x
                      ),
                    }))
                  }
                  placeholder="Specializare / Diplomă"
                  className="min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)]"
                />
                <input
                  type="text"
                  value={edu.period}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      education: prev.education.map((x) =>
                        x.id === edu.id ? { ...x, period: e.target.value } : x
                      ),
                    }))
                  }
                  placeholder="Perioadă"
                  className="min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)]"
                />
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      education: prev.education.filter((x) => x.id !== edu.id),
                    }))
                  }
                  aria-label="Șterge educația"
                  className="rounded-xl p-2 text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Optional modular sections */}
      {visibleSections.languages && (
        <section className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-sm font-extrabold text-[var(--text)]">
              Limbi străine
            </h3>
            <button
              type="button"
              onClick={addLanguage}
              className="text-xs font-bold text-[var(--primary)] hover:underline"
            >
              + Adaugă limbă
            </button>
          </div>
          {(form.languages || []).map((lang) => (
            <div key={lang.id} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={lang.language}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    languages: (prev.languages || []).map((l) =>
                      l.id === lang.id ? { ...l, language: e.target.value } : l
                    ),
                  }))
                }
                placeholder="Limbă (ex. Engleză)"
                className="min-h-[38px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs text-[var(--text)]"
              />
              <select
                value={lang.level}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    languages: (prev.languages || []).map((l) =>
                      l.id === lang.id
                        ? { ...l, level: e.target.value as JobLanguageItem['level'] }
                        : l
                    ),
                  }))
                }
                className="min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs text-[var(--text)]"
              >
                <option value="Începător A1–A2">Începător A1–A2</option>
                <option value="Mediu B1–B2">Mediu B1–B2</option>
                <option value="Avansat C1–C2">Avansat C1–C2</option>
                <option value="Nativ">Nativ</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    languages: (prev.languages || []).filter((l) => l.id !== lang.id),
                  }))
                }
                className="p-1.5 text-[var(--danger)]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </section>
      )}

      {visibleSections.skills && (
        <section className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="font-heading text-sm font-extrabold text-[var(--text)]">
            Competențe & unelte
          </h3>
          <div className="flex gap-2">
            <input
              type="text"
              value={skillInput}
              onChange={(e) => setSkillInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && skillInput.trim()) {
                  e.preventDefault();
                  setForm((prev) => ({
                    ...prev,
                    skills: Array.from(new Set([...(prev.skills || []), skillInput.trim()])),
                  }));
                  setSkillInput('');
                }
              }}
              placeholder="ex. Excel, Sudură TIG, React, Stivuitor..."
              className="min-h-[38px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs text-[var(--text)]"
            />
            <button
              type="button"
              onClick={() => {
                if (!skillInput.trim()) return;
                setForm((prev) => ({
                  ...prev,
                  skills: Array.from(new Set([...(prev.skills || []), skillInput.trim()])),
                }));
                setSkillInput('');
              }}
              className="rounded-xl bg-[var(--primary)] px-3 text-xs font-bold text-white"
            >
              Adaugă
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(form.skills || []).map((sk) => (
              <span
                key={sk}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] px-3 py-1 text-xs font-semibold text-[var(--primary)]"
              >
                {sk}
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      skills: (prev.skills || []).filter((s) => s !== sk),
                    }))
                  }
                  className="ml-0.5 text-[10px] font-bold"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </section>
      )}

      {visibleSections.drivingLicenses && (
        <section className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="font-heading text-sm font-extrabold text-[var(--text)]">
            Permis de conducere
          </h3>
          <div className="flex flex-wrap gap-2">
            {DRIVING_CODES.map((code) => {
              const active = (form.drivingLicenses || []).includes(code);
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() =>
                    setForm((prev) => {
                      const curr = prev.drivingLicenses || [];
                      return {
                        ...prev,
                        drivingLicenses: active
                          ? curr.filter((c) => c !== code)
                          : [...curr, code],
                      };
                    })
                  }
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                      : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]'
                  }`}
                >
                  Cat. {code}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {visibleSections.certifications && (
        <section className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="font-heading text-sm font-extrabold text-[var(--text)]">
            Atestate & certificări
          </h3>
          <div className="flex gap-2">
            <input
              type="text"
              value={certInput}
              onChange={(e) => setCertInput(e.target.value)}
              placeholder="ex. Autorizație ANRE, ISCIR, Atestat marfă..."
              className="min-h-[38px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs text-[var(--text)]"
            />
            <button
              type="button"
              onClick={() => {
                if (!certInput.trim()) return;
                setForm((prev) => ({
                  ...prev,
                  certifications: [...(prev.certifications || []), certInput.trim()],
                }));
                setCertInput('');
              }}
              className="rounded-xl bg-[var(--primary)] px-3 text-xs font-bold text-white"
            >
              Adaugă
            </button>
          </div>
          <ul className="space-y-1 text-xs">
            {(form.certifications || []).map((cert, i) => (
              <li
                key={`${cert}-${i}`}
                className="flex items-center justify-between rounded-lg bg-[var(--surface-muted)] px-3 py-1.5"
              >
                <span>{cert}</span>
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      certifications: (prev.certifications || []).filter((_, idx) => idx !== i),
                    }))
                  }
                  className="text-[var(--danger)]"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {visibleSections.links && (
        <section className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="font-heading text-sm font-extrabold text-[var(--text)]">
            Portofoliu / Linkuri
          </h3>
          <div className="flex gap-2">
            <input
              type="url"
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              placeholder="https://linkedin.com/in/..."
              className="min-h-[38px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs text-[var(--text)]"
            />
            <button
              type="button"
              onClick={() => {
                if (!linkInput.trim()) return;
                setForm((prev) => ({
                  ...prev,
                  links: [...(prev.links || []), linkInput.trim()],
                }));
                setLinkInput('');
              }}
              className="rounded-xl bg-[var(--primary)] px-3 text-xs font-bold text-white"
            >
              Adaugă
            </button>
          </div>
          <ul className="space-y-1 text-xs">
            {(form.links || []).map((lnk, i) => (
              <li
                key={`${lnk}-${i}`}
                className="flex items-center justify-between rounded-lg bg-[var(--surface-muted)] px-3 py-1.5"
              >
                <span className="truncate text-[var(--primary)]">{lnk}</span>
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      links: (prev.links || []).filter((_, idx) => idx !== i),
                    }))
                  }
                  className="ml-2 text-[var(--danger)]"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {visibleSections.availability && (
        <section className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--text)]">
              Disponibilitate
            </label>
            <select
              value={form.availability || 'Imediat'}
              onChange={(e) =>
                setForm({
                  ...form,
                  availability: e.target.value as JobProfile['availability'],
                })
              }
              className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs text-[var(--text)]"
            >
              <option value="Imediat">Imediat</option>
              <option value="Preaviz 15 zile">Preaviz 15 zile</option>
              <option value="Preaviz 30 zile">Preaviz 30 zile</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--text)]">
              Salariu dorit (opțional)
            </label>
            <input
              type="text"
              value={form.expectedSalary || ''}
              onChange={(e) => setForm({ ...form, expectedSalary: e.target.value })}
              placeholder="ex. 4.500 lei net"
              className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs text-[var(--text)]"
            />
          </div>
        </section>
      )}

      {/* + Adaugă secțiune (Europass style) */}
      {availableOptionalKeys.length > 0 && (
        <div className="relative">
          <button
            type="button"
            id="cv-add-section-btn"
            onClick={() => setAddMenuOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-[var(--primary)] bg-[var(--primary-soft)]/50 px-4 py-2.5 text-xs font-bold text-[var(--primary)] hover:bg-[var(--primary-soft)]"
          >
            <Plus className="h-4 w-4" />
            Adaugă secțiune
          </button>
          {addMenuOpen && (
            <div className="mt-2 flex flex-wrap gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-md">
              {availableOptionalKeys.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setVisibleSections((prev) => ({ ...prev, [key]: true }));
                    if (key === 'languages' && (!form.languages || form.languages.length === 0)) {
                      addLanguage();
                    }
                    setAddMenuOpen(false);
                  }}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--primary)] hover:text-[var(--primary)]"
                >
                  + {OPTIONAL_SECTION_LABELS[key]}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Action bar */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5 sm:p-4">
        <button
          type="submit"
          id="cv-save-profile-btn"
          disabled={saving}
          className="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--primary)] px-3 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-60 sm:px-5 sm:text-sm"
        >
          {saving ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Save className="h-4 w-4 shrink-0" />}
          <span>{saving ? 'Se salvează...' : 'Salvează'}</span>
        </button>

        <button
          type="button"
          id="cv-export-pdf-btn"
          disabled={exporting}
          onClick={() => void handleExportPdf()}
          className="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs font-bold text-[var(--text)] hover:border-[var(--primary)] disabled:opacity-60 sm:px-4"
        >
          {exporting ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          ) : (
            <Download className="h-4 w-4 shrink-0 text-[var(--primary)]" />
          )}
          <span>Descarcă CV PDF</span>
        </button>

        <button
          type="button"
          onClick={() => setConfirmDeleteOpen(true)}
          className="col-span-2 inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-rose-200 px-3.5 text-xs font-bold text-[var(--danger)] hover:bg-[var(--danger-bg)] sm:col-span-1 sm:ml-auto"
        >
          <Trash2 className="h-4 w-4 shrink-0" />
          <span>Șterge CV-ul</span>
        </button>
      </div>

      {confirmDeleteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm space-y-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl">
            <h3 className="font-heading text-base font-extrabold text-[var(--text)]">
              Ștergi CV-ul și datele de job?
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Profilul tău de CV va fi șters definitiv conform GDPR. Aplicările deja trimise rămân
              în istoricul firmelor respective.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-bold text-[var(--text-muted)]"
              >
                Anulează
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDeleteAll()}
                className="rounded-xl bg-[var(--danger)] px-4 py-2 text-xs font-bold text-white"
              >
                {deleting ? 'Se șterge...' : 'Da, șterge definitiv'}
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
