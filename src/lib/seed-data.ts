import type { Conversation, Listing, Message, Review, Transaction, UserProfile } from './types';

export const DEMO_CURRENT_USER_ID = 'usr-demo-eu';

export const SEED_USERS: UserProfile[] = [
  {
    id: 'usr-1',
    name: 'Mihai Ionescu',
    avatar_url: null,
    phone: '0722 418 930',
    email: 'mihai.ionescu@zoona.ro',
    phone_verified: true,
    id_verified: true,
    avg_response_minutes: 12,
    rating_avg: 9.7,
    rating_count: 28,
    city: 'Constanța',
    county: 'Constanța',
    bio: 'Vând exclusiv lucruri personale îngrijite. Prefer predare personală cu probă pe loc în Constanța sau Murfatlar.',
    created_at: '2022-04-15T10:00:00.000Z',
  },
  {
    id: 'usr-2',
    name: 'Ioana Munteanu',
    avatar_url: null,
    phone: '0745 802 114',
    email: 'ioana.munteanu@zoona.ro',
    phone_verified: true,
    id_verified: true,
    avg_response_minutes: 15,
    rating_avg: 9.9,
    rating_count: 19,
    city: 'București',
    county: 'București',
    bio: 'Răspund rapid la mesaje pe Zoona. Predare personală zona Titan / Unirii.',
    created_at: '2023-02-10T10:00:00.000Z',
  },
  {
    id: 'usr-3',
    name: 'Mihai Dumitrescu',
    avatar_url: null,
    phone: '0751 390 227',
    email: 'mihai.dumitrescu@zoona.ro',
    phone_verified: true,
    id_verified: false,
    avg_response_minutes: 25,
    rating_avg: 9.5,
    rating_count: 14,
    city: 'Cluj-Napoca',
    county: 'Cluj',
    bio: 'Pasionat de tehnologie și ciclism. Toate produsele se pot testa înainte de cumpărare.',
    created_at: '2021-11-03T10:00:00.000Z',
  },
  {
    id: 'usr-4',
    name: 'Elena Ionescu',
    avatar_url: null,
    phone: '0766 112 894',
    email: 'elena.ionescu@zoona.ro',
    phone_verified: true,
    id_verified: true,
    avg_response_minutes: 10,
    rating_avg: 9.8,
    rating_count: 34,
    city: 'Timișoara',
    county: 'Timiș',
    bio: 'Proprietar. Vând și închiriez imobiliare și mobilier bine întreținut în Timișoara.',
    created_at: '2022-09-21T10:00:00.000Z',
  },
  {
    id: 'usr-5',
    name: 'AutoNord Iași SRL',
    avatar_url: null,
    phone: '0733 900 451',
    email: 'contact@autonord-iasi.example',
    phone_verified: true,
    id_verified: true,
    avg_response_minutes: 18,
    rating_avg: 9.4,
    rating_count: 42,
    city: 'Iași',
    county: 'Iași',
    bio: 'Parc auto verificat în Iași. Mașini cu istoric transparent și test-drive inclus.',
    created_at: '2021-06-12T10:00:00.000Z',
  },
  {
    id: 'usr-6',
    name: 'Radu Stan',
    avatar_url: null,
    phone: '0728 665 301',
    email: 'radu.stan@zoona.ro',
    phone_verified: true,
    id_verified: false,
    avg_response_minutes: 20,
    rating_avg: 9.2,
    rating_count: 9,
    city: 'Brașov',
    county: 'Brașov',
    bio: 'Predare personală în Brașov (zona Tractorul / Coresi).',
    created_at: '2024-01-08T10:00:00.000Z',
  },
  {
    id: DEMO_CURRENT_USER_ID,
    name: 'Cristian Marinescu',
    avatar_url: null,
    phone: '0721 550 182',
    email: 'cristian@zoona.ro',
    phone_verified: true,
    id_verified: false,
    avg_response_minutes: 14,
    rating_avg: 9.6,
    rating_count: 7,
    city: 'Constanța',
    county: 'Constanța',
    bio: 'Cont Zoona. Predare personală în Constanța și împrejurimi.',
    created_at: '2023-08-22T10:00:00.000Z',
  },
];

export const SEED_LISTINGS: Listing[] = [];

export const SEED_TRANSACTIONS: Transaction[] = [];

export const SEED_REVIEWS: Review[] = [];

export const SEED_CONVERSATIONS: Conversation[] = [];

export const SEED_MESSAGES: Message[] = [];

export function getSeedUserById(id: string): UserProfile | undefined {
  return SEED_USERS.find((u) => u.id === id);
}
