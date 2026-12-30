import { revalidatePath, revalidateTag } from 'next/cache';
import { resolveListingCategory } from './categories';
import { findCityByNameOrSlug } from './locations';

export const PUBLIC_LISTINGS_TAG = 'public-listings';

export function revalidatePublicListings(
  listingId?: string | null,
  input?: object | null
): void {
  const data = input as Record<string, unknown> | null | undefined;
  try {
    revalidateTag(PUBLIC_LISTINGS_TAG, { expire: 0 });

    const paths = new Set<string>([
      '/',
      '/anunturi',
      '/favorite',
      '/sitemap.xml',
      '/llms.txt',
      '/api/listings',
      '/api/search',
    ]);
    if (listingId) {
      paths.add('/anunt/' + listingId);
      if (data && typeof data.slug === 'string') {
        paths.add('/anunt/' + data.slug + '-' + listingId);
      }
    }
    if (data) {
      try {
        const resolved = resolveListingCategory(
          String(data.category_id || ''),
          (data.subcategorySlug || data.subcategory) as string | undefined
        );
        const category = resolved.category;
        if (category) {
          paths.add('/anunturi/' + category.slug);
          const city = findCityByNameOrSlug(String(data.city || ''));
          if (city) paths.add('/anunturi/' + category.slug + '/' + city.slug);
        }
      } catch {
        // Dynamic route patterns below still cover category pages.
      }
      if (typeof data.user_id === 'string' && data.user_id) {
        paths.add('/profil/' + data.user_id);
        paths.add('/vanzator/' + data.user_id);
      }
    }
    paths.forEach((path) => revalidatePath(path));
    revalidatePath('/anunt/[slug]', 'page');
    revalidatePath('/anunturi/[categorie]', 'page');
    revalidatePath('/anunturi/[categorie]/[oras]', 'page');
    revalidatePath('/profil/[id]', 'page');
    revalidatePath('/sitemap/[id]', 'page');
  } catch {
    console.warn('[listings] Could not revalidate public pages');
  }
}
