import { ROMANIAN_CITIES } from './locations';
import type {
  JobEducationItem,
  JobExperienceItem,
  JobLanguageItem,
  JobProfile,
} from './types';

export interface ParsedCvResult {
  extractedProfile: Omit<JobProfile, 'uid' | 'updatedAt'>;
  missingOrUncertainFields: string[];
}

const SECTION_PATTERNS: Array<{
  key: 'summary' | 'experience' | 'education' | 'languages' | 'skills' | 'certifications';
  regex: RegExp;
}> = [
  {
    key: 'summary',
    regex: /^(despre mine|profil profesional|profil|obiectiv|rezumat|sumar|about me|summary|profile|objective)\b[:\s]*$/i,
  },
  {
    key: 'experience',
    regex: /^(experien[tț][aă]\s*(profesional[aă]|de munc[aă])?|istoric profesional|work experience|professional experience|experience|employment)\b[:\s]*$/i,
  },
  {
    key: 'education',
    regex: /^(educa[tț]ie(\s*[&și]+\s*(formare|cursuri))?|studii|formare profesional[aă]|education|academic)\b[:\s]*$/i,
  },
  {
    key: 'languages',
    regex: /^(limbi\s*(str[aă]ine|cunoscute)?|languages?)\b[:\s]*$/i,
  },
  {
    key: 'skills',
    regex: /^(competen[tț]e(\s*(digitale|tehnice|cheie))?|abilit[aă][tț]i|aptitudini|skills|technical skills|key skills)\b[:\s]*$/i,
  },
  {
    key: 'certifications',
    regex: /^(atestate|certific[aă]ri|cursuri|diplome|certifications|licenses)\b[:\s]*$/i,
  },
];

const KNOWN_LANGUAGES = [
  'Engleză',
  'Germană',
  'Franceză',
  'Italiană',
  'Spaniolă',
  'Maghiară',
  'Rusă',
  'Turcă',
  'Olandeză',
];

function stripDiacriticsLower(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function mapLanguageLevel(line: string): JobLanguageItem['level'] {
  const lower = stripDiacriticsLower(line);
  if (/(nativ|matern|native)/.test(lower)) return 'Nativ';
  if (/(c1|c2|avansat|fluent|proficient|advanced)/.test(lower)) return 'Avansat C1–C2';
  if (/(b1|b2|mediu|intermediar|intermediate)/.test(lower)) return 'Mediu B1–B2';
  return 'Începător A1–A2';
}

function parseExperienceLines(lines: string[]): JobExperienceItem[] {
  if (lines.length === 0) return [];
  const items: JobExperienceItem[] = [];
  const dateRangeRe =
    /((?:0?[1-9]|1[0-2])[./-])?(?:19|20)\d{2}\s*[-–—]\s*(?:(?:0?[1-9]|1[0-2])[./-])?(?:(?:19|20)\d{2}|prezent|present|acum|curent)/i;

  let current: Partial<JobExperienceItem> | null = null;
  const flush = () => {
    if (current && (current.role || current.company)) {
      items.push({
        id: `exp-${items.length + 1}`,
        role: (current.role || 'Rol profesional').trim(),
        company: (current.company || '').trim(),
        city: current.city?.trim() || '',
        startDate: current.startDate || '',
        endDate: current.endDate || '',
        current: Boolean(current.current),
        description: (current.description || '').trim(),
      });
    }
    current = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const dateMatch = line.match(dateRangeRe);
    if (dateMatch) {
      flush();
      const rangeStr = dateMatch[0];
      const parts = rangeStr.split(/[-–—]/).map((p) => p.trim());
      const isCurrent = /prezent|present|acum|curent/i.test(parts[1] || '');
      const rest = line.replace(rangeStr, '').replace(/[|•·()]/g, ' ').trim();
      const titleParts = rest.split(/\s+la\s+|\s+at\s+|\s*[-–,|]\s*/i).filter(Boolean);
      current = {
        role: titleParts[0] || rest || '',
        company: titleParts[1] || '',
        startDate: parts[0] || '',
        endDate: isCurrent ? '' : parts[1] || '',
        current: isCurrent,
        description: '',
      };
    } else if (!current) {
      const titleParts = line.split(/\s+la\s+|\s+at\s+|\s*[-–,|]\s*/i).filter(Boolean);
      current = {
        role: titleParts[0] || line,
        company: titleParts[1] || '',
        startDate: '',
        endDate: '',
        description: '',
      };
    } else if (!current.company && line.length < 70 && !line.startsWith('-') && !line.startsWith('•')) {
      current.company = line;
    } else {
      const cleanDesc = line.replace(/^[•\-*]\s*/, '');
      current.description = current.description
        ? `${current.description}\n${cleanDesc}`
        : cleanDesc;
    }
  }
  flush();
  return items.slice(0, 8);
}

function parseEducationLines(lines: string[]): JobEducationItem[] {
  if (lines.length === 0) return [];
  const items: JobEducationItem[] = [];
  const yearRe = /(?:19|20)\d{2}(?:\s*[-–—]\s*(?:(?:19|20)\d{2}|prezent|present))?/i;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    const match = line.match(yearRe);
    if (match || items.length === 0) {
      const period = match ? match[0] : '';
      const clean = line.replace(period, '').replace(/[|•·()]/g, ' ').trim();
      const parts = clean.split(/[-–,|]/).map((p) => p.trim()).filter(Boolean);
      items.push({
        id: `edu-${items.length + 1}`,
        institution: parts[0] || clean || 'Instituție de învățământ',
        degree: parts[1] || '',
        period,
      });
    } else if (items.length > 0 && !items[items.length - 1].degree) {
      items[items.length - 1].degree = line;
    }
  }
  return items.slice(0, 6);
}

export function parseCvTextLocally(
  rawText: string,
  fallbackUser?: {
    name?: string;
    email?: string;
    phone?: string;
    county?: string;
    city?: string;
  }
): ParsedCvResult {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const allLines = normalized
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  // 1. Contact & Links
  const emailMatch = normalized.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const email = (emailMatch?.[0] || fallbackUser?.email || '').trim();

  const phoneMatch = normalized.match(/(?:\+?4\s?0|0)\s?7[\d\s.-]{8,11}/);
  const phone = (phoneMatch?.[0]?.replace(/\s+/g, ' ').trim() || fallbackUser?.phone || '').trim();

  const linkMatches = normalized.match(/https?:\/\/[^\s)>,]+/gi) || [];
  const links = Array.from(new Set(linkMatches)).slice(0, 5);

  // 2. Driving licenses
  const drivingLicenses = new Set<string>();
  const licenseRegex = /(?:permis(?:\s+de\s+conducere)?|categoria|cat\.?)\s*[:\-]?\s*([ABCD](?:E)?|TR)\b/gi;
  let licMatch: RegExpExecArray | null;
  while ((licMatch = licenseRegex.exec(normalized)) !== null) {
    const code = licMatch[1].toUpperCase();
    if (code === 'TR') drivingLicenses.add('Tr');
    else drivingLicenses.add(code);
  }

  // 3. Name & Location from top lines
  let fullName = '';
  for (const line of allLines.slice(0, 6)) {
    if (
      line.length >= 4 &&
      line.length <= 50 &&
      !/@/.test(line) &&
      !/\d{4,}/.test(line) &&
      !/^(cv|curriculum vitae|resume)$/i.test(line) &&
      !SECTION_PATTERNS.some((p) => p.regex.test(line))
    ) {
      fullName = line;
      break;
    }
  }
  if (!fullName && fallbackUser?.name) {
    fullName = fallbackUser.name;
  }

  let city = fallbackUser?.city || '';
  let county = fallbackUser?.county || '';
  const headerBlock = stripDiacriticsLower(allLines.slice(0, 10).join(' '));
  for (const c of ROMANIAN_CITIES) {
    const normCity = stripDiacriticsLower(c.name);
    if (normCity.length >= 4 && headerBlock.includes(normCity)) {
      city = c.name;
      county = c.county;
      break;
    }
  }

  // 4. Split into sections
  const buckets: Record<
    'summary' | 'experience' | 'education' | 'languages' | 'skills' | 'certifications',
    string[]
  > = {
    summary: [],
    experience: [],
    education: [],
    languages: [],
    skills: [],
    certifications: [],
  };

  let activeSection: keyof typeof buckets | null = null;
  for (const line of allLines) {
    const matched = SECTION_PATTERNS.find((p) => p.regex.test(line));
    if (matched) {
      activeSection = matched.key;
      continue;
    }
    if (activeSection) {
      buckets[activeSection].push(line);
    }
  }

  const summary = buckets.summary.join(' ').slice(0, 600);
  const experience = parseExperienceLines(buckets.experience);
  const education = parseEducationLines(buckets.education);

  // 5. Languages
  const languages: JobLanguageItem[] = [];
  const langSource = buckets.languages.join('\n') || normalized;
  for (const langName of KNOWN_LANGUAGES) {
    const normLang = stripDiacriticsLower(langName);
    const matchingLine = langSource
      .split('\n')
      .find((l) => stripDiacriticsLower(l).includes(normLang));
    if (matchingLine) {
      languages.push({
        id: `lang-${languages.length + 1}`,
        language: langName,
        level: mapLanguageLevel(matchingLine),
      });
    }
  }

  // 6. Skills
  const skillsRaw = buckets.skills
    .join(', ')
    .split(/[,•|;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s.length <= 40);
  const skills = Array.from(new Set(skillsRaw)).slice(0, 20);

  // 7. Certifications
  const certifications = Array.from(
    new Set(
      buckets.certifications
        .map((c) => c.replace(/^[•\-*]\s*/, '').trim())
        .filter((c) => c.length >= 3 && c.length <= 120)
    )
  ).slice(0, 10);

  // 8. Desired title heuristic (first experience role if available)
  const desiredTitle = experience[0]?.role || '';

  const missingOrUncertainFields: string[] = [];
  if (!fullName) missingOrUncertainFields.push('fullName');
  if (!email) missingOrUncertainFields.push('email');
  if (!phone) missingOrUncertainFields.push('phone');
  if (!city) missingOrUncertainFields.push('city');
  if (!desiredTitle) missingOrUncertainFields.push('desiredTitle');
  if (!summary) missingOrUncertainFields.push('summary');
  if (experience.length === 0) missingOrUncertainFields.push('experience');
  if (education.length === 0) missingOrUncertainFields.push('education');

  return {
    extractedProfile: {
      fullName,
      email,
      phone,
      county,
      city,
      desiredTitle,
      summary,
      experience,
      education,
      languages,
      skills,
      drivingLicenses: Array.from(drivingLicenses),
      certifications,
      links,
      availability: 'Imediat',
      expectedSalary: '',
      missingOrUncertainFields,
    },
    missingOrUncertainFields,
  };
}
