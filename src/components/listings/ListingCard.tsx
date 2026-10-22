"use client";

import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { inr } from "@/lib/format";
import { listingPath } from "@/lib/listing-slug";
import { useAppState, useHydrated } from "@/lib/store/store";
import { distanceTo, getUser, isMine } from "@/lib/store/selectors";
import type { Listing } from "@/lib/types";
import { FavoriteButton } from "./FavoriteButton";
import { ListingMedia } from "./ListingMedia";

const CARD_SIZES = "(min-width: 1024px) 280px, (min-width: 600px) 33vw, 50vw";

export function ListingCard({ listing, priority }: { listing: Listing; priority?: boolean }) {
  const state = useAppState();
  const hydrated = useHydrated();
  const owner = getUser(state, listing.ownerId);
  const mine = hydrated && isMine(state, listing);
  const distance = distanceTo(state, listing);
  const where = mine ? "Your item" : distance != null ? `${distance} km away` : listing.area;

  return (
    <article className="card">
      <Link href={listingPath(listing)} className="card-link">
        <div className="thumb">
          <ListingMedia
            image={listing.images[0]}
            art={listing.art}
            alt={listing.name}
            sizes={CARD_SIZES}
            priority={priority}
          />
        </div>
        <div className="body">
          <h3 className="name">{listing.name}</h3>
          <div className="price">
            {inr(listing.pricePerDay)} <small>/ day</small>
          </div>
          <div className="owner">
            <Avatar id={listing.ownerId} name={owner?.name ?? "Member"} image={owner?.image} size="s" />
            <div className="meta">
              <div className="nm">{owner?.name ?? "BorrowHere member"}</div>
              <div className="rt">
                {owner?.ratingAsLender != null ? `★ ${owner.ratingAsLender} · ` : "New · "}
                {where}
              </div>
            </div>
          </div>
        </div>
      </Link>
      <FavoriteButton listingId={listing.id} name={listing.name} />
    </article>
  );
}
