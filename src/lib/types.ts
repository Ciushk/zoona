export type Currency = 'RON' | 'EUR';

export type ListingCondition = 'nou' | 'ca_nou' | 'folosit' | 'defect';
export type SellerType = 'persoana_fizica' | 'firma';
export type AccountType = 'individual' | 'business';
export type BusinessVerificationStatus = 'pending' | 'verified' | 'rejected';
export type AnafStatus = 'active' | 'inactive' | 'deregistered';
export type ListingStatus =
  | 'active'
  | 'pending_review'
  | 'rejected'
  | 'expired'
  | 'sold'
  | 'paused'
  | 'archived'
  | 'draft'
  | 'suspended'
  | 'deleted';
export type CategoryPriceTier = 'standard' | 'medium' | 'premium';
export type PromotionTier =
  | 'none'
  | 'bump'
  | 'start_3d'
  | 'standard_7d'
  | 'pro_30d'
  | 'promoted_7d'
  | 'boost_14d';

export interface BusinessProfile {
  cui: string;
  companyName: string;
  regCom?: string;
  address: string;
  county?: string;
  city?: string;
  vatPayer: boolean;
  anafStatus: AnafStatus;
  anafCheckedAt: string;
  phone?: string;
  email?: string;
  contactPerson?: string;
  website?: string;
  description?: string;
  schedule?: string;
  logoUrl?: string;
  verificationStatus: BusinessVerificationStatus;
  rejectionReason?: string;
  verifiedAt?: string | null;
}

export interface SavedAddress {
  county: string;
  city: string;
  streetAddress?: string;
}

export type NotificationCategory =
  | 'chat'
  | 'saved_searches'
  | 'price_drops'
  | 'price_alerts'
  | 'my_listings'
  | 'reviews'
  | 'business';

export interface NotificationChannelPreference {
  push: boolean;
  email: boolean;
}

export type NotificationPreferences = Record<NotificationCategory, NotificationChannelPreference>;

export interface PushSubscriptionRecord {
  id: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  deviceLabel: string;
  userAgent: string;
  createdAt: string;
  lastUsedAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  avatar_url?: string | null;
  phone: string;
  email?: string;
  contactEmail?: string;
  savedAddress?: SavedAddress;
  notificationEmail?: string;
  emailNotificationsEnabled?: boolean;
  notificationsMuted?: boolean;
  notificationPromptDismissedAt?: string | null;
  notificationPreferences?: Partial<NotificationPreferences>;
  phone_verified: boolean;
  id_verified: boolean;
  email_verified?: boolean;
  auth_provider?: 'google' | 'facebook' | 'email';
  accountType?: AccountType;
  onboardingCompleted?: boolean;
  role?: 'user' | 'admin';
  businessProfile?: BusinessProfile;
  banned?: boolean;
  bannedAt?: string | null;
  chatSuspended?: boolean;
  suspendedReason?: string;
  suspendedAt?: string | null;
  suspendedUntil?: string | null;
  suspendedDays?: number | null;
  spamStrikes?: number;
  blockedUsers?: string[];
  avg_response_minutes?: number | null;
  response_sample_count?: number;
  rating_avg: number;
  rating_count: number;
  city: string;
  county: string;
  bio?: string;
  firstListingPromoUsed?: boolean;
  firstListingPromoListingId?: string;
  firstListingPromoGrantedAt?: string;
  created_at: string;
}

export type InteractionMode =
  | 'product'
  | 'vehicle'
  | 'property_sale'
  | 'property_rent'
  | 'stay'
  | 'property_mixed'
  | 'job'
  | 'service'
  | 'pet'
  | 'ticket'
  | 'local_food';

export type SubcategoryPriceMode =
  | 'sale'
  | 'sale_or_free'
  | 'rent'
  | 'stay'
  | 'property_mixed'
  | 'salary'
  | 'service'
  | 'adoption';

export type PriceType = 'fixed' | 'negotiable' | 'free' | 'exchange' | 'on_request';

export interface AttributeField {
  key: string;
  label: string;
  type: 'select' | 'chips' | 'multiselect' | 'number' | 'range' | 'text' | 'boolean';
  filterType?: 'multiselect' | 'range' | 'select' | 'boolean';
  options?: string[];
  unit?: string;
  placeholder?: string;
  required?: boolean;
  filterable?: boolean;
  showAtCategoryLevel?: boolean;
  showOnCard?: boolean;
  presets?: { label: string; min?: number; max?: number }[];
  conditionalOn?: { key: string; values: string[] };
}

export type CategoryAttributeField = AttributeField;
export type CategoryAttribute = AttributeField;

export interface Subcategory {
  slug: string;
  name: string;
  interactionMode?: InteractionMode;
  priceMode?: SubcategoryPriceMode;
  conditionRequired?: boolean;
  attributes_schema: AttributeField[];
}

export interface Category {
  id: string;
  parent_id: string | null;
  slug: string;
  name: string;
  shortName: string;
  icon: string;
  description: string;
  defaultInteractionMode?: InteractionMode;
  attributes_schema?: AttributeField[];
  subcategories: Subcategory[];
}

export interface ListingImage {
  id: string;
  listing_id: string;
  url: string;
  thumbUrl?: string;
  alt?: string;
  position: number;
}

export interface SellerSummary {
  name: string;
  avatar?: string;
  verified?: boolean;
  accountType?: AccountType;
  ratingAvg?: number;
  ratingCount?: number;
  memberSince?: string;
}

export interface Listing {
  id: string;
  user_id: string;
  sellerSummary?: SellerSummary;
  category_id: string;
  subcategory?: string;
  subcategorySlug?: string;
  title: string;
  slug: string;
  description: string;
  price: number;
  currency: Currency;
  priceType?: PriceType;
  exchange_for?: string;
  salaryFrom?: number;
  salaryTo?: number;
  negotiable: boolean;
  condition?: ListingCondition;
  seller_type: SellerType;
  is_accessory: boolean;
  attributes: Record<string, string | number | boolean | string[]>;
  county: string;
  city: string;
  neighborhood?: string;
  streetAddress?: string;
  showExactAddress?: boolean;
  lat: number;
  lng: number;
  local_pickup_only: boolean;
  ships_by_courier: boolean;
  contact_phone?: string;
  contact_email?: string;
  contact_name?: string;
  company_name?: string;
  company_cui?: string;
  website?: string;
  whatsapp_phone?: string;
  hidePhone?: boolean;
  sellerType?: AccountType;
  sellerVerifiedBusiness?: boolean;
  hideSellerProfile?: boolean;
  moderationNote?: string;
  status: ListingStatus;
  stock?: number | null;
  sold_on_zoona?: boolean;
  expires_at?: string;
  expiryReminderSentAt?: string | null;
  expiredNotificationSentAt?: string | null;
  promoted_until?: string | null;
  homepage_promoted_until?: string | null;
  auto_bumps_remaining?: number;
  next_bump_at?: string | null;
  promotion_tier: PromotionTier;
  bumped_at: string;
  views_count: number;
  favorites_count: number;
  market_price_hint?: 'pret_bun' | 'corect' | null;
  thumbnailUrl?: string;
  imageThumbs?: string[];
  imagesCount?: number;
  images: ListingImage[];
  created_at: string;
  updated_at: string;
}

export interface PromotionOrder {
  id: string;
  listing_id: string;
  user_id: string;
  category?: string;
  price_tier?: CategoryPriceTier;
  tier: Exclude<PromotionTier, 'none'>;
  amount_ron: number;
  currency?: 'RON';
  stripe_session_id?: string | null;
  stripe_payment_intent?: string | null;
  status: 'pending' | 'paid' | 'failed' | 'demo_paid';
  paid_at?: string;
  created_at: string;
}

export interface SavedSearch {
  id: string;
  user_id: string;
  label: string;
  query: string;
  category_slug?: string;
  subcategory_slug?: string;
  county?: string;
  city?: string;
  radius_km?: number;
  url?: string;
  filters: Record<string, string>;
  created_at: string;
}

export interface Conversation {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  sellerProfileRevealed?: boolean;
  participant_names?: Record<string, string>;
  buyerName?: string;
  sellerName?: string;
  updated_at?: string;
  last_message_at: string;
  unread_count: number;
  unread_by_buyer?: number;
  unread_by_seller?: number;
  last_message_text?: string;
  last_message_sender_id?: string;
}

export interface SaleCompletedMeta {
  transactionId: string;
  listingId: string;
  listingTitle: string;
  listingPrice: string;
  listingCity: string;
  listingThumb?: string;
  sellerId: string;
  sellerName: string;
  buyerId: string;
  buyerName?: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  text: string;
  created_at: string;
  read: boolean;
  safetyWarning?: boolean;
  is_system?: boolean;
  type?: 'sale_completed';
  meta?: SaleCompletedMeta;
}

export interface SpamIncident {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  reason: string;
  reasonCode?: string;
  messageSnippet: string;
  listingId?: string | null;
  conversationId?: string | null;
  status?: 'open' | 'resolved';
  resolution?: 'banned' | 'unblocked';
  createdAt: string;
}

export interface UserReport {
  id: string;
  reporterId: string;
  reporterName?: string;
  reporterEmail?: string;
  reportedUserId: string;
  reportedUserName?: string;
  reportedUserEmail?: string;
  conversationId?: string | null;
  listingId?: string | null;
  reason: string;
  details?: string;
  status: 'open' | 'resolved';
  resolution?: 'banned' | 'unblocked';
  createdAt: string;
}

export type RatingStepValue = 2.5 | 5 | 7.5 | 10;
export type ReviewerRole = 'buyer' | 'seller';
export type TransactionStatus = 'completed' | 'cancelled';

export interface Transaction {
  id: string;
  listing_id: string;
  listing_title?: string;
  seller_id: string;
  buyer_id: string | null;
  quantity?: number;
  marked_sold_at: string;
  review_window_ends_at: string;
  status: TransactionStatus;
}

export interface ReviewScores {
  communication: RatingStepValue;
  reliability: RatingStepValue;
  item_as_described?: RatingStepValue;
}

export interface Review {
  id: string;
  transaction_id: string;
  listing_id: string;
  listing_title?: string;
  reviewer_id: string;
  reviewer_name?: string;
  reviewee_id: string;
  reviewer_role: ReviewerRole;
  scores: ReviewScores;
  stars?: number;
  tags?: string[];
  overall_score: number;
  comment: string;
  reply_text?: string | null;
  reply_at?: string | null;
  is_published: boolean;
  deleted_by_author_at?: string | null;
  created_at: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  category?: NotificationCategory;
  type?: 'review_invite' | 'review_published';
  transaction_id?: string;
  listing_id?: string;
  title: string;
  body: string;
  href: string;
  read: boolean;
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
  locationCenter?: { name: string; lat: number; lng: number };
  q?: string;
  searchInDescription?: boolean;
  category?: string;
  subcategory?: string;
  county?: string;
  city?: string;
  radiusKm?: number;
  minPrice?: number;
  maxPrice?: number;
  currency?: Currency;
  includeFreeOrNegotiable?: boolean;
  withPriceOnly?: boolean;
  offerType?: 'all' | 'priced' | 'exchange' | 'free';
  condition?: ListingCondition | '';
  conditions?: ListingCondition[];
  sellerType?: SellerType | '';
  productScope?: 'all' | 'main' | 'accessory';
  localPickup?: boolean;
  shipsByCourier?: boolean;
  withPhotosOnly?: boolean;
  sort?: SortOption;
  dynamicAttributes?: Record<string, string>;
  dynamicMultiAttributes?: Record<string, string[]>;
  dynamicRangeAttributes?: Record<string, { min?: number; max?: number }>;
  // Dynamic category attributes (kept for backward compatibility)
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

export type JobApplicationStatus =
  | 'new'
  | 'seen'
  | 'reviewing'
  | 'interview'
  | 'hired'
  | 'rejected';

export interface JobExperienceItem {
  id: string;
  role: string;
  company: string;
  city?: string;
  startDate: string;
  endDate?: string;
  current?: boolean;
  description?: string;
}

export interface JobEducationItem {
  id: string;
  institution: string;
  degree: string;
  period: string;
}

export interface JobLanguageItem {
  id: string;
  language: string;
  level: 'Începător A1–A2' | 'Mediu B1–B2' | 'Avansat C1–C2' | 'Nativ';
}

export interface JobProfile {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  county: string;
  city: string;
  desiredTitle: string;
  summary: string;
  experience: JobExperienceItem[];
  education: JobEducationItem[];
  languages?: JobLanguageItem[];
  skills?: string[];
  drivingLicenses?: string[];
  certifications?: string[];
  links?: string[];
  availability?: 'Imediat' | 'Preaviz 15 zile' | 'Preaviz 30 zile';
  expectedSalary?: string;
  cvPdfKey?: string | null;
  cvPdfName?: string | null;
  missingOrUncertainFields?: string[];
  updatedAt: string;
  createdAt?: string;
}

export interface JobApplication {
  id: string;
  jobId: string;
  jobSlug?: string;
  jobTitle: string;
  employerId: string;
  employerName?: string;
  applicantId: string;
  applicantSnapshot: JobProfile;
  attachOriginalPdf?: boolean;
  cvPdfKey?: string | null;
  cvPdfName?: string | null;
  coverNote?: string;
  status: JobApplicationStatus;
  employerNotes?: string;
  createdAt: string;
  updatedAt: string;
}
