import type { PromotionTier } from './types';

export interface PromotionPackage {
  id: Exclude<PromotionTier, 'none'>;
  name: string;
  shortName: string;
  priceRon: number;
  durationDays: number;
  autoBumps: number;
  badgeLabel?: string;
  tagline: string;
  features: string[];
  highlighted?: boolean;
  stripePriceEnvKey: string;
}

/**
 * Configurare centralizată pentru pachetele opționale de promovare Zoona.
 * Publicarea anunțurilor rămâne 100% GRATUITĂ în toate categoriile.
 */
export const PROMOTION_PACKAGES: PromotionPackage[] = [
  {
    id: 'bump',
    name: 'Reactualizare în top',
    shortName: 'Reactualizare',
    priceRon: 7,
    durationDays: 1,
    autoBumps: 1,
    tagline: 'Urcă anunțul în capul listei o dată',
    features: [
      'Afișare imediată în primele poziții din categorie',
      'Ideal pentru un impuls rapid în weekend',
      'Fără abonament sau reînnoire automată',
    ],
    stripePriceEnvKey: 'STRIPE_PRICE_BUMP',
  },
  {
    id: 'promoted_7d',
    name: 'Promovat 7 zile',
    shortName: 'Promovat 7 zile',
    priceRon: 19,
    durationDays: 7,
    autoBumps: 0,
    badgeLabel: 'Promovat',
    tagline: 'Badge discret „Promovat” + rotație în top',
    features: [
      'Rotație în primele poziții din categorie și zonă',
      'Etichetă discretă „Promovat” pe cardul anunțului',
      'Vizibilitate crescută timp de 7 zile calendaristice',
    ],
    highlighted: true,
    stripePriceEnvKey: 'STRIPE_PRICE_PROMOTED_7D',
  },
  {
    id: 'boost_14d',
    name: 'Boost Maxim 14 zile',
    shortName: 'Boost Maxim',
    priceRon: 35,
    durationDays: 14,
    autoBumps: 2,
    badgeLabel: 'Promovat',
    tagline: 'În top + chenar subtil de accent + 2 reactualizări automate',
    features: [
      'Prioritate maximă în rezultate și în zona ta',
      'Chenar subtil de accent coral pentru atenție imediată',
      '2 reactualizări automate incluse (ziua 5 și ziua 10)',
    ],
    stripePriceEnvKey: 'STRIPE_PRICE_BOOST_14D',
  },
];

export function getPromotionPackage(id: string): PromotionPackage | undefined {
  return PROMOTION_PACKAGES.find((pkg) => pkg.id === id);
}
