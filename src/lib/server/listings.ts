import "server-only";
import { legacyIdPrefixFromSlug, legacyListingSlug, slugifyListingName } from "@/lib/listing-slug";
import { collections, type ListingDoc } from "./models";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function listingCanonicalSlug(doc: Pick<ListingDoc, "id" | "name" | "slug">): string {
  return doc.slug || legacyListingSlug(doc.name, doc.id);
}

/**
 * Resolves current slugs, legacy UUID routes, and deterministic fallback slugs
 * for old rows that pre-date the slug field.
 */
export async function findListingByRouteKey(key: string): Promise<ListingDoc | null> {
  const isPublicId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key);
  const exact = await collections.listings.findOne(
    isPublicId
      ? { id: key, status: { $ne: "deleted" } }
      : { slug: key, status: { $ne: "deleted" } },
  );
  if (exact) return exact;

  const prefix = legacyIdPrefixFromSlug(key);
  if (!prefix) return null;
  const matches = await collections.listings
    .find({ id: { $regex: `^${escapeRegex(prefix)}-`, $options: "i" }, status: { $ne: "deleted" } })
    .limit(2)
    .toArray();
  if (matches.length !== 1) return null;
  return legacyListingSlug(matches[0].name, matches[0].id) === key ? matches[0] : null;
}

export function listingSlugCandidate(name: string, attempt = 0): string {
  const base = slugifyListingName(name);
  return attempt === 0 ? base : `${base}-${attempt + 1}`;
}
