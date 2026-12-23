export const LEGAL_CONFIG = {
  brandName: 'Zoona',
  domain: 'zoona.ro',
  companyName: 'PIXEL WEBAPP S.R.L.',
  cui: '54870881',
  regCom: 'J2026038031009',
  vatStatus: 'Neînregistrată în scopuri de TVA',
  address: 'Mun. Mangalia, Str. Henny Ignatie nr. 13, bl. CP1, parter, ap. 4, jud. Constanța, România',
  administrator: 'Andrei Popescu',
  phone: '+40 754 428 408',
  phoneHref: 'tel:+40754428408',
  contactEmail: 'contact@pixel-webapp.ro',
  dsaEmail: 'contact@pixel-webapp.ro',
  companyWebsite: 'https://pixel-webapp.ro',
  paymentProcessor: 'Stripe Payments Europe Ltd (Irlanda)',
  lastUpdated: '23 decembrie 2026',
  version: '2.0',
  anpcUrl: 'https://anpc.ro',
  anpcSalUrl: 'https://anpc.ro/ce-este-sal/',
  anpcSalPortalUrl: 'https://reclamatiisal.anpc.ro',
  anspdcpUrl: 'https://www.dataprotection.ro',
} as const;

export interface LegalNavPage {
  href: string;
  title: string;
  shortTitle: string;
}

export const LEGAL_PAGES: LegalNavPage[] = [
  { href: '/termeni', title: 'Termeni și condiții de utilizare', shortTitle: 'Termeni și condiții' },
  { href: '/confidentialitate', title: 'Politica de confidențialitate (GDPR)', shortTitle: 'Confidențialitate (GDPR)' },
  { href: '/cookies', title: 'Politica de cookies', shortTitle: 'Politica de cookies' },
  { href: '/reguli', title: 'Reguli de publicare și anunțuri interzise', shortTitle: 'Reguli de publicare' },
  { href: '/siguranta', title: 'Ghid de siguranță și anti-fraudă', shortTitle: 'Siguranță & anti-fraudă' },
  { href: '/raporteaza', title: 'Raportare conținut ilegal & DSA', shortTitle: 'Raportează conținut (DSA)' },
  { href: '/contact', title: 'Contact și date firmă', shortTitle: 'Contact & date firmă' },
];
