/**
 * Configurație retenție și confidențialitate Zoona Joburi.
 * Decizii aprobate de Andrei la 31.12.2026:
 * - D1: ștergere automată aplicări (cvSnapshot, PDF, mesaje) la 90 de zile după închiderea/expirarea jobului
 * - D2: pe CV-ul vizibil angajatorilor, telefonul, emailul și PDF-ul rămân ascunse până când candidatul răspunde firmei
 * - D3: vizibilitatea CV-ului se oprește automat după 12 luni fără logare
 */
export const JOBS_RETENTION_CONFIG = {
  APPLICATION_RETENTION_DAYS: 90,
  CV_INACTIVITY_MONTHS: 12,
  HIDE_CONTACT_ON_PUBLIC_CV_UNTIL_REPLY: true,
  RETENTION_CLEANUP_ENABLED: true,
  JOB_FREE_DURATION_DAYS: 30,
} as const;
