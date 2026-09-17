import type { Metadata } from "next";
import { ListingDetailScreen } from "@/features/listing/ListingDetailScreen";
import { categoryLabel } from "@/lib/data/categories";
import { inr } from "@/lib/format";
import { collections } from "@/lib/server/models";
import { publicIdSchema } from "@/lib/server/validation";

export async function generateMetadata(props: PageProps<"/items/[id]">): Promise<Metadata> {
  const { id: rawId } = await props.params;
  const parsed = publicIdSchema.safeParse(rawId);
  if (!parsed.success) return { title: "Item", robots: { index: false } };
  try {
    const listing = await collections.listings.findOne({ id: parsed.data, status: "active" });
    if (!listing) return { title: "Item", robots: { index: false } };
    const description = `${inr(listing.pricePerDay)}/day · ${categoryLabel(listing.category)} in ${listing.area}, ${listing.city}. ${listing.description}`.slice(0, 180);
    return {
      title: `Borrow ${listing.name}`,
      description,
      openGraph: { title: `Borrow ${listing.name} on BorrowBox`, description, images: listing.images[0]?.src ? [listing.images[0].src] : undefined },
      alternates: { canonical: `/items/${listing.id}` },
    };
  } catch {
    return { title: "Item" };
  }
}

export default async function ItemPage(props: PageProps<"/items/[id]">) {
  const { id } = await props.params;
  return <ListingDetailScreen id={id} />;
}
