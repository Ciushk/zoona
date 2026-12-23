import type { NotificationCategory, NotificationPreferences } from './types';

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  chat: { push: true, email: true },
  saved_searches: { push: true, email: true },
  price_drops: { push: true, email: true },
  price_alerts: { push: true, email: true },
  my_listings: { push: true, email: true },
  reviews: { push: true, email: false },
  business: { push: true, email: true },
};

export const NOTIFICATION_CATEGORY_META: Array<{
  key: NotificationCategory;
  label: string;
  description: string;
  businessOnly?: boolean;
}> = [
  {
    key: 'chat',
    label: 'Mesaje noi în chat',
    description: 'Când primești un mesaj nou de la un cumpărător sau vânzător.',
  },
  {
    key: 'saved_searches',
    label: 'Căutări salvate',
    description: 'Anunțuri noi care se potrivesc filtrelor și razei tale salvate.',
  },
  {
    key: 'price_alerts',
    label: 'Alerte scădere preț',
    description: 'Când un vânzător reduce prețul unui anunț urmărit.',
  },
  {
    key: 'price_drops',
    label: 'Oferte & reduceri de preț',
    description: 'Scăderi de preț la anunțurile tale Favorite și oferte speciale Zoona.',
  },
  {
    key: 'my_listings',
    label: 'Anunțurile mele',
    description: 'Aprobare/respingere moderare, anunț care expiră în 3 zile, anunț expirat și promovări.',
  },
  {
    key: 'reviews',
    label: 'Recenzii & evaluări',
    description: 'Când primești o evaluare nouă sau ești invitat să evaluezi o tranzacție.',
  },
  {
    key: 'business',
    label: 'Cont de firmă',
    description: 'Actualizări verificare CUI ANAF și status moderare firmă.',
    businessOnly: true,
  },
];

export function resolveNotificationPreferences(
  partial?: Partial<NotificationPreferences> | null
): NotificationPreferences {
  return {
    chat: {
      push: partial?.chat?.push ?? DEFAULT_NOTIFICATION_PREFERENCES.chat.push,
      email: partial?.chat?.email ?? DEFAULT_NOTIFICATION_PREFERENCES.chat.email,
    },
    saved_searches: {
      push: partial?.saved_searches?.push ?? DEFAULT_NOTIFICATION_PREFERENCES.saved_searches.push,
      email: partial?.saved_searches?.email ?? DEFAULT_NOTIFICATION_PREFERENCES.saved_searches.email,
    },
    price_drops: {
      push: partial?.price_drops?.push ?? DEFAULT_NOTIFICATION_PREFERENCES.price_drops.push,
      email: partial?.price_drops?.email ?? DEFAULT_NOTIFICATION_PREFERENCES.price_drops.email,
    },
    price_alerts: {
      push: partial?.price_alerts?.push ?? DEFAULT_NOTIFICATION_PREFERENCES.price_alerts.push,
      email: partial?.price_alerts?.email ?? DEFAULT_NOTIFICATION_PREFERENCES.price_alerts.email,
    },
    my_listings: {
      push: partial?.my_listings?.push ?? DEFAULT_NOTIFICATION_PREFERENCES.my_listings.push,
      email: partial?.my_listings?.email ?? DEFAULT_NOTIFICATION_PREFERENCES.my_listings.email,
    },
    reviews: {
      push: partial?.reviews?.push ?? DEFAULT_NOTIFICATION_PREFERENCES.reviews.push,
      email: partial?.reviews?.email ?? DEFAULT_NOTIFICATION_PREFERENCES.reviews.email,
    },
    business: {
      push: partial?.business?.push ?? DEFAULT_NOTIFICATION_PREFERENCES.business.push,
      email: partial?.business?.email ?? DEFAULT_NOTIFICATION_PREFERENCES.business.email,
    },
  };
}
