export function slugifyListingName(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72)
    .replace(/-+$/g, "");
  return slug || "item";
}

/** Fallback route for legacy records that do not have a persisted slug yet. */
export function legacyListingSlug(name: string, id: string): string {
  return `${slugifyListingName(name)}-${id.slice(0, 8).toLowerCase()}`;
}

export function listingPath(listing: { slug: string }): string {
  return `/items/${encodeURIComponent(listing.slug)}`;
}

export function legacyIdPrefixFromSlug(value: string): string | null {
  const match = value.match(/-([0-9a-f]{8})$/i);
  return match?.[1]?.toLowerCase() ?? null;
}
