import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ListingDetailScreen } from "@/features/listing/ListingDetailScreen";
import { categoryLabel } from "@/lib/data/categories";
import { inr } from "@/lib/format";
import { findListingByRouteKey, listingCanonicalSlug } from "@/lib/server/listings";
import { listingRouteKeySchema } from "@/lib/server/validation";

export async function generateMetadata(props: PageProps<"/items/[id]">): Promise<Metadata> {
  const { id: rawId } = await props.params;
  const parsed = listingRouteKeySchema.safeParse(rawId);
  if (!parsed.success) return { title: "Item", robots: { index: false } };
  try {
    const listing = await findListingByRouteKey(parsed.data);
    if (!listing || listing.status !== "active") return { title: "Item", robots: { index: false } };
    const description =
      `${inr(listing.pricePerDay)}/day · ${categoryLabel(listing.category)} in ${listing.area}, ${listing.city}. ${listing.description}`.slice(
        0,
        180,
      );
    const slug = listingCanonicalSlug(listing);
    return {
      title: `Borrow ${listing.name}`,
      description,
      openGraph: {
        title: `Borrow ${listing.name} on BorrowHere`,
        description,
        images: listing.images[0]?.src ? [listing.images[0].src] : undefined,
        url: `/items/${slug}`,
      },
      alternates: { canonical: `/items/${slug}` },
    };
  } catch {
    return { title: "Item" };
  }
}

export default async function ItemPage(props: PageProps<"/items/[id]">) {
  const { id } = await props.params;
  const parsed = listingRouteKeySchema.safeParse(id);
  if (parsed.success) {
    const listing = await findListingByRouteKey(parsed.data);
    if (listing) {
      const canonicalSlug = listingCanonicalSlug(listing);
      if (id !== canonicalSlug) redirect(`/items/${canonicalSlug}`);
    }
  }
  return <ListingDetailScreen id={id} />;
}
