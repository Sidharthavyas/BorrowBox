"use client";

import Link from "next/link";
import { ListingMedia } from "@/components/listings/ListingMedia";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { ScreenSkeleton } from "@/components/ui/Skeleton";
import { inr } from "@/lib/format";
import { listingPath } from "@/lib/listing-slug";
import { useSession } from "@/lib/store/hooks";
import { getListing } from "@/lib/store/selectors";

export function PublishedScreen({ id }: { id: string }) {
  const { state, hydrated } = useSession();
  if (!hydrated) return <ScreenSkeleton />;
  const listing = getListing(state, id);
  if (!listing) {
    return (
      <div className="screen narrow">
        <EmptyState
          headingLevel={1}
          title="Listing not found"
          body="It may have been removed."
          action={{ label: "Back to home", href: "/" }}
        />
      </div>
    );
  }
  return (
    <div className="screen narrow fade">
      <div className="success-wrap">
        <div className="tickcircle">
          <Icon name="check" size={40} />
        </div>
        <h1 style={{ fontSize: 24 }}>Your item is live 🎉</h1>
        <p className="sub mt12">
          People near you can now request to borrow it. You&apos;ll get their requests under Activity.
        </p>
        <div className="panel mt24 item-summary">
          <div className="mthumb s60">
            <ListingMedia image={listing.images[0]} art={listing.art} alt={listing.name} sizes="60px" />
          </div>
          <div className="meta">
            <div className="title">{listing.name}</div>
            <div className="tiny mt8">
              {inr(listing.pricePerDay)} / day · {inr(listing.deposit)} deposit · {listing.area}
            </div>
          </div>
        </div>
      </div>
      <div className="pad mt24 btn-stack">
        <Link href={listingPath(listing)} className="btn btn-primary">
          View listing
        </Link>
        <Link href="/" className="btn btn-ghost">
          Back to home
        </Link>
      </div>
    </div>
  );
}
