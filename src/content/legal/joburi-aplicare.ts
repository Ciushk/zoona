/**
 * Texte legale aprobate de Andrei (31.12.2026) — sursa: /workspace/zoona-legal/10-joburi-texte-cv-aplicari.md
 * Publicate verbatim (fără marcajele interne [D1], [D2], [D3]).
 */

export function getJobApplyLegalNoteLong(companyName: string): {
  beforeLink: string;
  linkLabel: string;
  linkHref: string;
  afterLink: string;
} {
  const safeName = companyName.trim() || 'Firma angajatoare';
  return {
    beforeLink: `Prin „Trimite aplicarea”, ${safeName} (firmă cu CUI verificat pe Zoona) primește în Mesaje Zoona o copie a CV-ului tău din profil, așa cum arată acum: datele personale și de contact, experiența, studiile, competențele, limbile, permisul și CV-ul PDF, dacă l-ai adăugat, plus mesajul tău. Firma folosește aceste date pentru recrutare pe propria răspundere, ca operator separat de date. Nu include în CV date care nu țin de job, cum ar fi CNP-ul sau informații despre sănătate. Detalii în `,
    linkLabel: 'Politica de confidențialitate',
    linkHref: '/confidentialitate#cv',
    afterLink: '.',
  };
}

export function getJobApplyLegalNoteShort(companyName: string): {
  beforeLink: string;
  linkLabel: string;
  linkHref: string;
  afterLink: string;
} {
  const safeName = companyName.trim() || 'Firma angajatoare';
  return {
    beforeLink: `${safeName} primește în Mesaje o copie a CV-ului tău de acum (inclusiv telefon, email și PDF, dacă l-ai adăugat) și mesajul tău, și le folosește pentru recrutare pe răspunderea ei. `,
    linkLabel: 'Detalii',
    linkHref: '/confidentialitate#cv',
    afterLink: '',
  };
}

export const CV_VISIBILITY_TOGGLE_LEGAL = {
  label: 'CV vizibil pentru angajatori',
  textOff: 'CV-ul tău ajunge doar la firmele la care aplici tu.',
  textOn:
    'Firmele cu CUI verificat pe Zoona îți pot găsi CV-ul în căutări și îți pot scrie în Mesaje. Telefonul, emailul și CV-ul PDF rămân ascunse până când răspunzi tu unei firme. Poți opri oricând, iar CV-ul dispare imediat din căutări. Dacă nu intri în cont 12 luni, vizibilitatea se oprește automat.',
} as const;
