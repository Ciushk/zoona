import type { UserProfile } from './types';
import { isBusinessUser } from './business-account';

/**
 * Strict allowlist sanitizer for public seller/user profiles.
 * Strips all PII (email, notificationEmail, contactEmail, phone, savedAddress)
 * and internal moderation/security fields (role, banned, chatSuspended, spamStrikes, suspendedReason).
 */
export function toPublicSellerProfile(user: UserProfile): UserProfile {
  const safeCity = user.savedAddress?.city?.trim() || user.city || '';
  const safeCounty = user.savedAddress?.county?.trim() || user.county || '';

  return {
    id: user.id,
    name: user.name,
    avatar_url: user.avatar_url || null,
    phone: '',
    email: '',
    phone_verified: Boolean(user.phone_verified),
    id_verified: Boolean(user.id_verified),
    email_verified: Boolean(user.email_verified),
    accountType: isBusinessUser(user) ? 'business' : user.accountType,
    bio: user.bio,
    avg_response_minutes: user.avg_response_minutes ?? null,
    response_sample_count: user.response_sample_count ?? 0,
    rating_avg: user.rating_avg ?? 0,
    rating_count: user.rating_count ?? 0,
    city: safeCity,
    county: safeCounty,
    created_at: user.created_at,
    ...(isBusinessUser(user) && user.businessProfile
      ? {
          businessProfile: {
            companyName: user.businessProfile.companyName,
            cui: user.businessProfile.cui,
            regCom: user.businessProfile.regCom,
            vatPayer: Boolean(user.businessProfile.vatPayer),
            address: '',
            county: user.businessProfile.county || safeCounty,
            city: user.businessProfile.city || safeCity,
            phone: '',
            logoUrl: user.businessProfile.logoUrl,
            description: user.businessProfile.description,
            website: user.businessProfile.website,
            schedule: user.businessProfile.schedule,
            verificationStatus: user.businessProfile.verificationStatus,
            anafStatus: user.businessProfile.anafStatus || 'active',
            anafCheckedAt: user.businessProfile.anafCheckedAt || '',
          },
        }
      : {}),
  };
}
