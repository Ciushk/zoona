export type JobApplyMethod = 'zoona' | 'external' | 'both';
export type JobStatus = 'draft' | 'active' | 'expired' | 'closed';
export type JobAppStatus = 'trimisa' | 'vazuta' | 'in_discutie' | 'respinsa' | 'angajat';
export type SalaryMode = 'fixed' | 'range' | 'negotiable' | 'confidential';

export interface JobDomainOption {
  slug: string;
  name: string;
  shortName: string;
}

export const JOB_DOMAINS: JobDomainOption[] = [
  { slug: 'meseriasi-constructori', name: 'Meseriași, Electricieni & Constructori', shortName: 'Meseriași & Construcții' },
  { slug: 'soferi-curierat', name: 'Șoferi, Curierat & Logistică', shortName: 'Șoferi & Logistică' },
  { slug: 'productie-depozit', name: 'Producție, Depozit & Muncă necalificată', shortName: 'Producție & Depozit' },
  { slug: 'vanzari-comercial', name: 'Vânzări, Casieri & Retail', shortName: 'Vânzări & Retail' },
  { slug: 'horeca', name: 'HoReCa & Turism', shortName: 'HoReCa & Turism' },
  { slug: 'it-birou', name: 'IT, Birou & Administrativ', shortName: 'IT & Birou' },
  { slug: 'ingrijire-menaj-bona', name: 'Îngrijire, Menaj & Bonă', shortName: 'Îngrijire & Menaj' },
  { slug: 'paza-protectie', name: 'Pază & Protecție', shortName: 'Pază & Protecție' },
  { slug: 'educatie-sanatate', name: 'Educație & Sănătate', shortName: 'Educație & Sănătate' },
  { slug: 'alte-joburi', name: 'Alte locuri de muncă', shortName: 'Alte joburi' },
];

export const JOB_SCHEDULE_OPTIONS = [
  'Full-time',
  'Part-time',
  'Proiect / Colaborare',
  'Sezonier',
  'Internship',
] as const;

export const JOB_WORK_MODE_OPTIONS = [
  'La sediu / Teren',
  'Hibrid',
  'Remote',
] as const;

export const JOB_CONTRACT_OPTIONS = [
  'Nedeterminat',
  'Determinat',
  'PFA / SRL',
  'Colaborare',
] as const;

export const JOB_EXPERIENCE_OPTIONS = [
  'Fără experiență',
  'Entry < 2 ani',
  'Mid 2–5 ani',
  'Senior 5+ ani',
] as const;

export const JOB_EDUCATION_OPTIONS = [
  'Necalificat',
  'Calificat / Liceu',
  'Student',
  'Facultate',
] as const;

export const JOB_ACCOMMODATION_OPTIONS = [
  'Nu',
  'Cazare asigurată',
  'Transport asigurat',
  'Ambele',
] as const;

export const JOB_BENEFIT_OPTIONS = [
  'Tichete de masă',
  'Decont transport',
  'Bonus de performanță',
  'Asigurare medicală privată',
  'Cazare',
  'Mașină de serviciu',
  'Program flexibil',
  'Training plătit',
] as const;

export const JOB_DRIVING_OPTIONS = [
  'Nu este necesar',
  'Cat. B',
  'Cat. C',
  'Cat. CE',
  'Cat. D',
  'Cat. A',
] as const;

export const JOB_LANGUAGE_OPTIONS = [
  'Engleză',
  'Germană',
  'Franceză',
  'Italiană',
  'Spaniolă',
  'Maghiară',
  'Altă limbă',
] as const;

export const JOB_AVAILABILITY_OPTIONS = [
  'Imediat',
  'Preaviz 15 zile',
  'Preaviz 30 zile',
] as const;

export const JOB_APP_STATUS_META: Record<
  JobAppStatus,
  {
    label: string;
    shortLabel: string;
    stepIndex: number;
    badgeCls: string;
  }
> = {
  trimisa: {
    label: 'Trimisă',
    shortLabel: 'Trimisă',
    stepIndex: 0,
    badgeCls:
      'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] dark:bg-[#1E3A8A]/40 dark:text-[#93C5FD] dark:border-[#1E40AF]',
  },
  vazuta: {
    label: 'Văzută',
    shortLabel: 'Văzută',
    stepIndex: 1,
    badgeCls:
      'bg-[#F1F5F9] text-[#334155] border border-[#CBD5E1] dark:bg-[#1E293B] dark:text-[#CBD5E1] dark:border-[#334155]',
  },
  in_discutie: {
    label: 'În discuție',
    shortLabel: 'În discuție',
    stepIndex: 2,
    badgeCls:
      'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] dark:bg-[#78350F]/40 dark:text-[#FCD34D] dark:border-[#92400E]',
  },
  respinsa: {
    label: 'Respinsă',
    shortLabel: 'Respinsă',
    stepIndex: 3,
    badgeCls:
      'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] dark:bg-[#7F1D1D]/40 dark:text-[#FCA5A5] dark:border-[#991B1B]',
  },
  angajat: {
    label: 'Angajat',
    shortLabel: 'Angajat',
    stepIndex: 3,
    badgeCls:
      'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] dark:bg-[#064E3B]/40 dark:text-[#6EE7B7] dark:border-[#065F46]',
  },
};

export interface JobCompany {
  id: string;
  ownerUid: string;
  name: string;
  cui: string;
  verifiedCui: boolean;
  logoUrl?: string | null;
  description?: string;
  website?: string;
  city?: string;
  county?: string;
  phone?: string;
  email?: string;
  createdAt: string;
  updatedAt: string;
}

export interface JobDescriptionSections {
  aboutRole: string;
  responsibilities: string;
  requirements: string;
}

export interface JobListing {
  id: string;
  slug: string;
  companyId: string;
  ownerUid: string;
  companyName: string;
  companyLogo?: string | null;
  companyVerifiedCui: boolean;
  companyCui?: string;
  title: string;
  domain: string;
  city: string;
  county: string;
  lat?: number;
  lng?: number;
  salaryMode: SalaryMode;
  salaryMin?: number | null;
  salaryMax?: number | null;
  currency: 'RON' | 'EUR';
  salaryType: 'Net' | 'Brut';
  schedule: string;
  workMode: string;
  contractType: string;
  experience: string;
  education: string;
  startDate?: string;
  accommodationTransport?: string;
  description: JobDescriptionSections;
  benefits: string[];
  drivingLicenses: string[];
  languages: string[];
  positionsCount: number;
  applyMethod: JobApplyMethod;
  externalUrl?: string | null;
  status: JobStatus;
  publishedAt: string;
  expiresAt: string;
  closedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  applicationsCount: number;
  externalClicksCount: number;
  viewsCount: number;
  legacyListingId?: string | null;
}

export interface CvExperienceItem {
  id: string;
  role: string;
  company: string;
  city?: string;
  startDate: string;
  endDate?: string;
  current?: boolean;
  description?: string;
}

export interface CvEducationItem {
  id: string;
  institution: string;
  degree: string;
  period: string;
}

export interface CvLanguageItem {
  id: string;
  language: string;
  level: 'Începător A1–A2' | 'Mediu B1–B2' | 'Avansat C1–C2' | 'Nativ';
}

export interface CandidateCV {
  uid: string;
  personal: {
    fullName: string;
    title: string;
    phone: string;
    email: string;
    city: string;
    county: string;
    availability: 'Imediat' | 'Preaviz 15 zile' | 'Preaviz 30 zile';
  };
  summary?: string;
  experience: CvExperienceItem[];
  education: CvEducationItem[];
  skills: string[];
  languages: CvLanguageItem[];
  drivingLicenses: string[];
  certifications?: string[];
  pdfKey?: string | null;
  pdfName?: string | null;
  /** Întotdeauna false implicit (regula GDPR art. 25 alin. 2). */
  visibleToEmployers: boolean;
  lastLoginAt: string;
  completionPercent: number;
  createdAt: string;
  updatedAt: string;
}

export interface JobApplicationDoc {
  id: string; // deterministic: `${jobId}_${candidateUid}`
  jobId: string;
  jobTitle: string;
  jobCity: string;
  companyId: string;
  companyName: string;
  candidateUid: string;
  cvSnapshot: CandidateCV;
  pdfKey?: string | null;
  pdfName?: string | null;
  message?: string;
  status: JobAppStatus;
  threadId: string;
  createdAt: string;
  updatedAt: string;
}

export interface JobThread {
  id: string; // `${jobId}_${candidateUid}`
  jobId: string;
  jobTitle: string;
  jobCity: string;
  jobStatus?: JobStatus;
  companyId: string;
  companyName: string;
  candidateUid: string;
  candidateName: string;
  candidateTitle?: string;
  applicationId?: string | null;
  hasApplication: boolean;
  applicationStatus?: JobAppStatus;
  candidateReplied: boolean;
  lastMessageText: string;
  lastMessageAt: string;
  lastMessageSenderUid: string;
  unreadEmployer: number;
  unreadCandidate: number;
  createdAt: string;
  updatedAt: string;
}

export interface JobMessage {
  id: string;
  threadId: string;
  senderUid: string;
  type: 'text' | 'application' | 'system';
  text: string;
  applicationId?: string | null;
  createdAt: string;
}

export interface SavedJobItem {
  jobId: string;
  title: string;
  companyName: string;
  city: string;
  salaryText: string;
  applyMethod: JobApplyMethod;
  schedule?: string;
  workMode?: string;
  savedAt: string;
}

export interface JobAlertItem {
  id: string;
  uid: string;
  query: string;
  city: string;
  radiusKm: number;
  domain?: string;
  frequency: 'imediat' | 'zilnic';
  active: boolean;
  createdAt: string;
}

export function getJobDomainName(slug: string): string {
  return JOB_DOMAINS.find((d) => d.slug === slug)?.name || 'Locuri de muncă';
}

export function formatJobSalary(job: Pick<JobListing, 'salaryMode' | 'salaryMin' | 'salaryMax' | 'currency' | 'salaryType'>): string {
  const cur = job.currency === 'EUR' ? '€' : 'lei';
  const suf = job.salaryType ? ` ${job.salaryType.toLowerCase()}` : '';
  if (job.salaryMode === 'confidential') return 'Salariu confidențial';
  if (job.salaryMode === 'negotiable') return 'Salariu negociabil';
  if (job.salaryMode === 'fixed' && job.salaryMin && job.salaryMin > 0) {
    return `${job.salaryMin.toLocaleString('ro-RO')} ${cur}${suf}`;
  }
  if (job.salaryMin && job.salaryMax && job.salaryMax > job.salaryMin) {
    return `${job.salaryMin.toLocaleString('ro-RO')} – ${job.salaryMax.toLocaleString('ro-RO')} ${cur}${suf}`;
  }
  if (job.salaryMin && job.salaryMin > 0) {
    return `de la ${job.salaryMin.toLocaleString('ro-RO')} ${cur}${suf}`;
  }
  return 'Salariu negociabil';
}

export function formatBucharestDate(iso: string | undefined | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('ro-RO', {
    timeZone: 'Europe/Bucharest',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatBucharestRelative(iso: string | undefined | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const diffMs = Date.now() - d.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 2) return 'Acum';
  if (mins < 60) return `acum ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `acum ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Ieri';
  if (days < 7) return `acum ${days} zile`;
  return new Intl.DateTimeFormat('ro-RO', {
    timeZone: 'Europe/Bucharest',
    day: '2-digit',
    month: 'short',
  }).format(d);
}

export function formatBucharestTime(iso: string | undefined | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('ro-RO', {
    timeZone: 'Europe/Bucharest',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function computeCvCompletion(cv: Partial<CandidateCV> | null | undefined): {
  percent: number;
  missing: string[];
} {
  if (!cv) {
    return {
      percent: 0,
      missing: ['Date personale', 'Experiență', 'Studii', 'Competențe', 'Limbi străine'],
    };
  }
  const missing: string[] = [];
  let score = 0;

  const p = cv.personal;
  if (p?.fullName?.trim() && p?.title?.trim()) score += 20;
  else missing.push('Nume și titlu profesional');

  if (p?.phone?.trim() || p?.email?.trim()) score += 15;
  else missing.push('Date de contact');

  if (p?.city?.trim()) score += 10;
  else missing.push('Oraș');

  if (cv.experience && cv.experience.length > 0) score += 20;
  else missing.push('Experiență profesională');

  if (cv.education && cv.education.length > 0) score += 10;
  else missing.push('Studii');

  if (cv.skills && cv.skills.length > 0) score += 10;
  else missing.push('Competențe');

  if (cv.languages && cv.languages.length > 0) score += 5;
  else missing.push('Limbi străine');

  if (cv.drivingLicenses && cv.drivingLicenses.length > 0) score += 5;
  if (cv.pdfKey) score += 5;

  return { percent: Math.min(100, score), missing };
}

export function isCvUsableForApply(cv: CandidateCV | null | undefined): boolean {
  if (!cv) return false;
  const hasName = Boolean(cv.personal?.fullName?.trim());
  const hasContact = Boolean(cv.personal?.phone?.trim() || cv.personal?.email?.trim());
  const hasSubstance = Boolean(
    cv.personal?.title?.trim() ||
      cv.experience?.length > 0 ||
      cv.education?.length > 0 ||
      cv.skills?.length > 0 ||
      cv.pdfKey
  );
  return hasName && hasContact && hasSubstance;
}

export function slugifyJobTitle(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function getCompanyInitials(name: string): string {
  const words = (name || 'Z')
    .replace(/^(SC|S\.C\.)\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'Z';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
