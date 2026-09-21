"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { inr } from "@/lib/format";
import { listingPath } from "@/lib/listing-slug";
import { useAppState, useHydrated } from "@/lib/store/store";
import { getUser, isMine } from "@/lib/store/selectors";
import type { Listing } from "@/lib/types";
import { ListingMedia } from "./ListingMedia";

export function ListingRow({ listing }: { listing: Listing }) {
  const state = useAppState();
  const hydrated = useHydrated();
  const owner = getUser(state, listing.ownerId);
  const mine = hydrated && isMine(state, listing);
  return (
    <Link href={listingPath(listing)} className="row-card">
      <div className="mthumb">
        <ListingMedia image={listing.images[0]} art={listing.art} alt={listing.name} sizes="74px" />
      </div>
      <div className="meta">
        <div className="title">{listing.name}</div>
        <div className="price-sm">
          {inr(listing.pricePerDay)} <small>/ day</small>
        </div>
        <div className="tiny mt8">
          {owner?.name ?? "Member"}
          {owner?.ratingAsLender != null ? ` · ★ ${owner.ratingAsLender}` : ""} · {mine ? "Your item" : listing.area}
        </div>
      </div>
      <Icon name="chev" size={16} color="var(--olive)" />
    </Link>
  );
}
