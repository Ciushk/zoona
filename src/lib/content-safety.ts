export const PROFANITY_WARNING_TEXT =
  'Atenție: Zoona nu tolerează limbajul vulgar sau jignitor. Cuvintele nepotrivite au fost înlocuite automat cu steluțe (***). Te rugăm să păstrezi un ton respectuos.';

export const LISTING_PHONE_IN_TEXT_ERROR =
  'Nu poți introduce numere de telefon în titlu sau descriere. Te rugăm să folosești câmpul dedicat de telefon din anunț.';

export const CHAT_PHONE_SHARED_WARNING_TEXT =
  'Atenție: A fost distribuit un număr de telefon în conversație. Pentru siguranța amândurora, păstrați discuția pe Zoona și nu trimiteți date bancare, coduri de verificare sau linkuri externe pe WhatsApp ori SMS.';

/**
 * Character-class mapping for Romanian/English profanity detection,
 * supporting diacritics, basic leetspeak (0->o, 1->i, 3->e, @->a, $->s),
 * and repeated characters.
 */
const CHAR_CLASS_MAP: Record<string, string> = {
  a: '[aăâ@4]',
  b: '[b8]',
  c: '[ck]',
  d: '[d]',
  e: '[e3]',
  f: '[f]',
  g: '[g]',
  h: '[h]',
  i: '[iî1!]',
  j: '[j]',
  k: '[k]',
  l: '[l1]',
  m: '[m]',
  n: '[n]',
  o: '[o0]',
  p: '[p]',
  q: '[q]',
  r: '[r]',
  s: '[sș$5]',
  t: '[tț7]',
  u: '[u]',
  v: '[v]',
  w: '[w]',
  x: '[x]',
  y: '[y]',
  z: '[z]',
};

/**
 * Explicit list of vulgar words, slurs, and severe insults (RO + common EN).
 * Matched with Unicode word boundaries so normal Romanian words like
 * "popular", "curier", "curat", "curte", "futuristic", "scump" are never flagged.
 */
const PROFANITY_WORDS: string[] = [
  // Romanian profanity & severe insults
  'pula',
  'pule',
  'puli',
  'pulii',
  'pulile',
  'pulilor',
  'pulica',
  'pulamea',
  'pulos',
  'puloasa',
  'pizda',
  'pizde',
  'pizdei',
  'pizdii',
  'pizdos',
  'pizdoasa',
  'muie',
  'muia',
  'muii',
  'muist',
  'muista',
  'muisti',
  'muiste',
  'muistu',
  'muisto',
  'fut',
  'fute',
  'futi',
  'futu',
  'futut',
  'fututa',
  'fututi',
  'futute',
  'futem',
  'futeti',
  'futere',
  'futai',
  'futacios',
  'coaie',
  'coaiele',
  'coios',
  'coioasa',
  'cur',
  'curu',
  'curul',
  'curului',
  'cururi',
  'curva',
  'curve',
  'curvei',
  'curvar',
  'curvari',
  'curvarie',
  'curvistina',
  'cacat',
  'cacati',
  'cacata',
  'cacaturi',
  'cacacios',
  'pisat',
  'pisati',
  'pisata',
  'sloboz',
  'slobozi',
  'sloboze',
  'labagiu',
  'labagii',
  'labagiule',
  'labar',
  'bulangiu',
  'bulangii',
  'bulangiule',
  'bulangioaica',
  'poponar',
  'poponari',
  'gauzar',
  'jegos',
  'jegoasa',
  'jegosi',
  'jegosule',
  'jegoaso',
  'idiot',
  'idioata',
  'idioti',
  'idioate',
  'idiotule',
  'imbecil',
  'imbecila',
  'imbecili',
  'imbecile',
  'imbecilule',
  'cretin',
  'cretina',
  'cretini',
  'cretine',
  'cretinule',
  'retardat',
  'retardata',
  'retardati',
  'retardate',
  'retardatule',
  'dobitoc',
  'dobitoaca',
  'dobitoci',
  'dobitocule',
  'tampit',
  'tampita',
  'tampiti',
  'tampite',
  'tampitule',
  'prostule',
  'proasto',
  'prostovan',
  'nenorocit',
  'nenorocita',
  'nenorociti',
  'nenorocitule',
  'nesimtit',
  'nesimtita',
  'nesimtiti',
  'nesimtitule',
  'javra',
  'javre',
  'javro',
  'zdreanta',
  'zdrente',
  'zdreanto',
  'tarfa',
  'tarfe',
  'tarfo',
  'jigodie',
  'jigodii',
  'gunoiule',
  'sictir',
  'matii',
  // Common English profanity
  'fuck',
  'fucker',
  'fucking',
  'fucked',
  'fucks',
  'motherfucker',
  'bitch',
  'bitches',
  'bitching',
  'asshole',
  'assholes',
  'shit',
  'shitty',
  'bullshit',
  'cunt',
  'dickhead',
  'whore',
  'slut',
];

/**
 * Common asterisk-masked variants like "p*la", "f*ck", "m*ie", "sh*t", "b*tch".
 */
const ASTERISK_MASKED_PATTERNS: string[] = [
  'p\\*+l[aăâ@4]+',
  'm\\*+i[e3]+',
  'p\\*+zd[aăâ@4]+',
  'f\\*+c?k(?:ing|ed|er|s)?',
  'sh\\*+t(?:ty)?',
  'b\\*+tch(?:es)?',
  'c\\*+rv[aăâ@4e]+',
];

function buildWordPattern(word: string): string {
  const letters = [...word];
  // Allow optional punctuation separators (., _, -, *) between letters for words >= 4 chars
  // so "p.u.l.a", "m.u.i.e", "f.u.t" (3+ chars with dots) are caught without matching normal prose.
  const sep = letters.length >= 4 ? '[.*_\\-]{0,2}' : '(?:\\.[.*_\\-]{0,1}|[.*_\\-]{0,1}(?=\\w))';
  const parts = letters.map((ch) => {
    const cls = CHAR_CLASS_MAP[ch] ?? ch;
    return `${cls}+`;
  });

  if (letters.length === 3) {
    // For 3-letter words like "cur", "fut": allow either plain repeated letters (fuuut)
    // or explicit dot/star/dash separators between ALL letters (f.u.t, f*u*t)
    const plain = parts.join('');
    const dotted = parts.join('[.*_\\-]');
    return `(?:${plain}|${dotted})`;
  }

  return parts.join(sep);
}

const COMBINED_PROFANITY_PATTERN = [
  ...PROFANITY_WORDS.map(buildWordPattern),
  ...ASTERISK_MASKED_PATTERNS,
  'ma[\\-_\\s]*tii',
  'mortii\\s+(?:tai|matii|ma[\\-_]?tii|vostri)',
].join('|');

const PROFANITY_REGEX = new RegExp(
  `(?<![\\p{L}\\p{N}_])(?:${COMBINED_PROFANITY_PATTERN})(?![\\p{L}\\p{N}_])`,
  'giu'
);

export function sanitizeProfanity(text: string): {
  sanitized: string;
  hadProfanity: boolean;
  matchedCount: number;
} {
  if (!text) {
    return { sanitized: text, hadProfanity: false, matchedCount: 0 };
  }

  let matchedCount = 0;
  const sanitized = text.replace(PROFANITY_REGEX, () => {
    matchedCount += 1;
    return '***';
  });

  return {
    sanitized,
    hadProfanity: matchedCount > 0,
    matchedCount,
  };
}

// International phone: +CC ... or 00CC ...
const INTL_PHONE_REGEX =
  /(?<![\p{L}\p{N}])(?:\+|00)\s*[1-9]\d?(?:[\s.\-()/]*\d){7,12}(?![\p{L}\p{N}])/gu;

// Romanian national phone: 07xx / 02x / 03x with optional separators, 9-13 digits total
const RO_NATIONAL_PHONE_REGEX =
  /(?<![\p{L}\p{N}])0[237](?:[\s.\-()/]*\d){7,11}(?![\p{L}\p{N}])/gu;

function countDigits(value: string): number {
  let count = 0;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 48 && code <= 57) count += 1;
  }
  return count;
}

export function containsPhoneNumber(text: string): boolean {
  if (!text) return false;

  INTL_PHONE_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = INTL_PHONE_REGEX.exec(text)) !== null) {
    const digits = countDigits(match[0]);
    if (digits >= 9 && digits <= 13) {
      return true;
    }
  }

  RO_NATIONAL_PHONE_REGEX.lastIndex = 0;
  while ((match = RO_NATIONAL_PHONE_REGEX.exec(text)) !== null) {
    const digits = countDigits(match[0]);
    if (digits >= 9 && digits <= 13) {
      return true;
    }
  }

  return false;
}
