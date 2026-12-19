export type Currency = 'RON' | 'EUR';

export type ListingCondition = 'nou' | 'ca_nou' | 'folosit' | 'defect';
export type SellerType = 'persoana_fizica' | 'firma';
export type ListingStatus = 'active' | 'sold' | 'paused' | 'draft';
export type PromotionTier = 'none' | 'bump' | 'promoted_7d' | 'boost_14d';

export interface UserProfile {
  id: string;
  name: string;
  avatar_url?: string | null;
  phone: string;
  email?: string;
  phone_verified: boolean;
  id_verified: boolean;
  avg_response_minutes: number;
  rating_avg: number;
  rating_count: number;
  city: string;
  county: string;
  bio?: string;
  created_at: string;
}

export interface CategoryAttributeField {
  key: string;
  label: string;
  type: 'select' | 'number' | 'text' | 'boolean';
  options?: string[];
  unit?: string;
  required?: boolean;
  placeholder?: string;
}

export interface Category {
  id: string;
  parent_id: string | null;
  slug: string;
  name: string;
  shortName: string;
  icon: string;
  description: string;
  attributes_schema: CategoryAttributeField[];
  subcategories?: { slug: string; name: string }[];
}

export interface ListingImage {
  id: string;
  listing_id: string;
  url: string;
  alt?: string;
  position: number;
}

export interface Listing {
  id: string;
  user_id: string;
  category_id: string;
  subcategory?: string;
  title: string;
  slug: string;
  description: string;
  price: number;
  currency: Currency;
  negotiable: boolean;
  condition: ListingCondition;
  seller_type: SellerType;
  is_accessory: boolean;
  attributes: Record<string, string | number | boolean>;
  county: string;
  city: string;
  neighborhood?: string;
  lat: number;
  lng: number;
  local_pickup_only: boolean;
  ships_by_courier: boolean;
  status: ListingStatus;
  promoted_until?: string | null;
  promotion_tier: PromotionTier;
  bumped_at: string;
  views_count: number;
  favorites_count: number;
  market_price_hint?: 'pret_bun' | 'corect' | null;
  images: ListingImage[];
  created_at: string;
  updated_at: string;
}

export interface PromotionOrder {
  id: string;
  listing_id: string;
  user_id: string;
  tier: Exclude<PromotionTier, 'none'>;
  amount_ron: number;
  stripe_session_id?: string | null;
  status: 'pending' | 'paid' | 'failed' | 'demo_paid';
  created_at: string;
}

export interface SavedSearch {
  id: string;
  user_id: string;
  label: string;
  query: string;
  category_slug?: string;
  city?: string;
  radius_km?: number;
  filters: Record<string, string>;
  created_at: string;
}

export interface Conversation {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  last_message_at: string;
  unread_count: number;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  text: string;
  created_at: string;
  read: boolean;
}

export interface Review {
  id: string;
  seller_id: string;
  author_id: string;
  author_name: string;
  rating: number;
  comment: string;
  listing_title?: string;
  created_at: string;
}

export interface Report {
  id: string;
  listing_id: string;
  reporter_id?: string | null;
  reason: string;
  details: string;
  created_at: string;
}

export type SortOption = 'relevanta' | 'noi' | 'pret_asc' | 'pret_desc' | 'aproape';

export interface SearchFilters {
  q?: string;
  category?: string;
  city?: string;
  radiusKm?: number;
  minPrice?: number;
  maxPrice?: number;
  currency?: Currency;
  condition?: ListingCondition | '';
  sellerType?: SellerType | '';
  productScope?: 'all' | 'main' | 'accessory';
  localPickup?: boolean;
  shipsByCourier?: boolean;
  withPhotosOnly?: boolean;
  sort?: SortOption;
  // Dynamic category attributes
  brand?: string;
  model?: string;
  storage?: string;
  batteryMin?: number;
  warranty?: string;
  yearMin?: number;
  kmMax?: number;
  fuel?: string;
  gearbox?: string;
}
