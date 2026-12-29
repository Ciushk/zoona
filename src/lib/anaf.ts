import { normalizeRomanianCounty } from './locations';
export type AnafLookupResult =
  | {
      found: true;
      cui: string;
      companyName: string;
      regCom: string;
      address: string;
      county?: string;
      vatPayer: boolean;
      isInactive: boolean;
      isDeregistered: boolean;
      status: 'active' | 'inactive' | 'deregistered';
      fallbackManual?: false;
    }
  | {
      found: false;
      cui: string;
      fallbackManual?: boolean;
      message: string;
    };

export function normalizeCui(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/^RO/i, '')
    .replace(/\s+/g, '')
    .replace(/\D/g, '');
}

export function isValidCuiFormat(cui: string): boolean {
  return /^\d{2,10}$/.test(cui);
}

function extractCountyFromAddress(address: string): string | undefined {
  const match = address.match(/JUD\.?\s*([A-ZĂÂÎȘȚŞŢ\- ]+)/i);
  if (match && match[1]) {
    return match[1].trim().split(',')[0].trim();
  }
  if (/BUCURE[ȘŞS]TI/i.test(address)) {
    return 'București';
  }
  return undefined;
}

export async function lookupCuiAtAnaf(rawCui: string): Promise<AnafLookupResult> {
  const cui = normalizeCui(rawCui);
  if (!isValidCuiFormat(cui)) {
    return {
      found: false,
      cui,
      message: 'CUI-ul trebuie să conțină între 2 și 10 cifre (fără prefixul RO).',
    };
  }

  const today = new Date().toISOString().slice(0, 10);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch('https://webservicesp.anaf.ro/api/PlatitorTvaRest/v9/tva', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify([{ cui: Number(cui), data: today }]),
      signal: controller.signal,
      cache: 'no-store',
    });

    if (!res.ok) {
      return {
        found: false,
        cui,
        fallbackManual: true,
        message:
          'Serviciul ANAF nu răspunde momentan. Poți completa datele manual — contul va intra în verificare.',
      };
    }

    const json = (await res.json()) as {
      found?: Array<{
        date_generale?: {
          cui?: number;
          data?: string;
          denumire?: string;
          adresa?: string;
          nrRegCom?: string;
          stare_inregistrare?: string;
        };
        inregistrare_scop_Tva?: {
          scpTVA?: boolean;
        };
        stare_inactiv?: {
          statusInactivi?: boolean;
        };
      }>;
    };

    const entry = Array.isArray(json.found) ? json.found[0] : undefined;
    if (!entry || !entry.date_generale || !entry.date_generale.denumire) {
      return {
        found: false,
        cui,
        message: `Nu am găsit nicio firmă cu CUI ${cui} în registrul public ANAF.`,
      };
    }

    const dg = entry.date_generale;
    const stareReg = (dg.stare_inregistrare || '').toUpperCase();
    const isDeregistered =
      stareReg.includes('RADIAT') || stareReg.includes('DIZOLV');
    const isInactive = Boolean(entry.stare_inactiv?.statusInactivi) || stareReg.includes('INACTIV');
    const status: 'active' | 'inactive' | 'deregistered' = isDeregistered
      ? 'deregistered'
      : isInactive
      ? 'inactive'
      : 'active';

    const address = (dg.adresa || '').trim();

    return {
      found: true,
      cui,
      companyName: (dg.denumire || '').trim(),
      regCom: (dg.nrRegCom || '').trim(),
      address,
      county: normalizeRomanianCounty(extractCountyFromAddress(address)) || extractCountyFromAddress(address),
      vatPayer: Boolean(entry.inregistrare_scop_Tva?.scpTVA),
      isInactive,
      isDeregistered,
      status,
    };
  } catch {
    return {
      found: false,
      cui,
      fallbackManual: true,
      message:
        'Serviciul ANAF nu răspunde momentan. Poți completa datele manual — contul va intra în verificare.',
    };
  } finally {
    clearTimeout(timer);
  }
}
