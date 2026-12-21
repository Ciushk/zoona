const PROHIBITED_TERMS = [
  'arma de foc',
  'pistol cu bile',
  'munitie',
  'muniție',
  'petarde',
  'artificii ilegale',
  'droguri',
  'canabis',
  'cocaina',
  'steroid',
  'medicamente cu reteta',
  'acte false',
  'buletin fals',
  'permis fals',
  'cont bancar de vanzare',
  'carduri clonate',
];

const PHISHING_PATTERNS: RegExp[] = [
  /olx[-\s.]?(livrare|plata|curier)/i,
  /fan[-\s.]?courier[-\s.]?(plata|verificare|link)/i,
  /sameday[-\s.]?(plata|verificare|link)/i,
  /(introdu|trimite|confirma).{0,25}(card|cvv|pin|iban)/i,
  /https?:\/\/(bit\.ly|tinyurl\.com|cutt\.ly|t\.me|wa\.me)\//i,
];

export interface ModerationCheckResult {
  flagged: boolean;
  reason?: string;
}

export function checkListingModeration(input: {
  title: string;
  description: string;
}): ModerationCheckResult {
  const combined = `${input.title}\n${input.description}`.toLowerCase();

  for (const term of PROHIBITED_TERMS) {
    if (combined.includes(term)) {
      return {
        flagged: true,
        reason: `Termen restricționat detectat („${term}”). Necesită verificare manuală.`,
      };
    }
  }

  for (const pattern of PHISHING_PATTERNS) {
    if (pattern.test(combined)) {
      return {
        flagged: true,
        reason: 'Link sau text suspect de tip phishing/plată externă. Necesită verificare manuală.',
      };
    }
  }

  return { flagged: false };
}
