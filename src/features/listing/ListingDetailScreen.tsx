"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BackButton } from "@/components/layout/BackButton";
import { FavoriteButton } from "@/components/listings/FavoriteButton";
import { ListingMedia } from "@/components/listings/ListingMedia";
import { ReviewCard } from "@/components/listings/ReviewCard";
import { ReportSheet } from "@/components/safety/ReportSheet";
import { SafetyCard } from "@/components/listings/SafetyCard";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { StarLine } from "@/components/ui/Rating";
import { ConfirmSheet } from "@/components/ui/Sheet";
import { apiRequest } from "@/lib/api/client";
import { inr } from "@/lib/format";
import { listingPath } from "@/lib/listing-slug";
import { shareLink } from "@/lib/share";
import { recordView, removeListing } from "@/lib/store/actions";
import { mergeState } from "@/lib/store/store";
import { useSession } from "@/lib/store/hooks";
import { distanceTo, getListing, getUser, isMine, pendingRequestFor } from "@/lib/store/selectors";
import { toast } from "@/lib/toast";
import type { Listing, PublicUser, Review } from "@/lib/types";

export function ListingDetailScreen({ id }: { id: string }) {
  const router = useRouter();
  const { state, hydrated, account } = useSession();
  const listing = getListing(state, id);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(!listing);
  const [reviews, setReviews] = useState<Review[]>([]);

  useEffect(() => {
    if (!hydrated) return;
    if (listing) {
      setDetailLoading(false);
      return;
    }
    const controller = new AbortController();
    setDetailLoading(true);
    void apiRequest<{ listing: Listing; owner: PublicUser | null }>(
      `/api/listings/${id}?location=${encodeURIComponent(state.location)}`,
      { cache: "no-store", signal: controller.signal },
    )
      .then((data) => {
        mergeState((current) => ({
          ...current,
          listings: [data.listing, ...current.listings.filter((item) => item.id !== data.listing.id)],
          accounts: data.owner
            ? { ...current.accounts, [data.owner.id]: { ...data.owner, email: "", phone: "" } }
            : current.accounts,
        }));
      })
      .catch(() => undefined)
      .finally(() => {
        if (!controller.signal.aborted) setDetailLoading(false);
      });
    return () => controller.abort();
  }, [hydrated, id, listing, state.location]);

  useEffect(() => {
    if (!listing) return;
    const controller = new AbortController();
    void apiRequest<{ items: Review[] }>(`/api/reviews?subjectId=${encodeURIComponent(listing.ownerId)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((data) => setReviews(data.items))
      .catch(() => undefined);
    return () => controller.abort();
  }, [listing?.ownerId]);

  useEffect(() => {
    if (hydrated && listing) recordView(listing.id);
  }, [hydrated, listing?.id]);

  if (!listing) {
    if (!hydrated || detailLoading) return <DetailSkeleton />;
    return (
      <div className="screen narrow">
        <header className="topbar bare">
          <BackButton />
          <div />
        </header>
        <EmptyState
          headingLevel={1}
          title="This item isn't available"
          body="The owner may have removed it. Plenty of other things are shared nearby."
          action={{ label: "Find something nearby", href: "/search" }}
        />
      </div>
    );
  }

  const owner = getUser(state, listing.ownerId);
  const mine = hydrated && isMine(state, listing);
  const distance = distanceTo(state, listing);
  const openRequest = account ? pendingRequestFor(state, listing.id, account.id) : undefined;
  const ownerFirst = owner?.name.split(" ")[0] ?? "the owner";
  const requestHref = `${listingPath(listing)}/request`;

  const onRemove = async () => {
    setConfirmOpen(false);
    const result = await removeListing(listing.id);
    if (!result.ok) return toast(result.error);
    toast("Listing removed");
    router.replace("/profile/listings");
  };

  return (
    <div className="screen wide detail">
      <Gallery listing={listing} />

      <div className="sheet">
        <div className="pad">
          <h1 style={{ fontSize: 24, lineHeight: 1.15 }}>{listing.name}</h1>
          <div className="price-lg mt8">
            {inr(listing.pricePerDay)} <small>/ day</small>
          </div>
          <div className="metaline">
            <Icon name="pin" size={14} color="var(--olive)" /> {listing.area}, {listing.city} ·{" "}
            {mine ? "Your item" : distance != null ? `${distance} km away` : "Distance shown after you set your area"}
          </div>

          <div className="divider" />

          {owner ? (
            <Link href={mine ? "/profile" : `/people/${owner.id}`} className="owner-row">
              <Avatar id={owner.id} name={owner.name} image={owner.image} size="l" />
              <div className="meta">
                <div className="name-row">
                  <span className="nm">{owner.name}</span>
                  {owner.verification.email ? (
                    <span className="pill verified">
                      <Icon name="check" size={11} color="var(--success)" /> Email verified
                    </span>
                  ) : null}
                </div>
                <div className="mt8">
                  <StarLine
                    rating={owner.ratingAsLender}
                    count={owner.lenderReviewCount ? `${owner.lenderReviewCount} lender reviews` : undefined}
                  />
                </div>
                {owner.bio ? (
                  <div className="tiny" style={{ marginTop: 3 }}>
                    {owner.bio}
                  </div>
                ) : null}
              </div>
              <Icon name="chev" size={17} color="var(--olive)" />
            </Link>
          ) : null}

          <div className="tiles mt16">
            <div className="tile">
              <Icon name="cal" size={18} />
              <div className="k">Availability</div>
              <div className="v">{listing.availabilityLabel}</div>
            </div>
            <div className="tile">
              <Icon name="shield" size={18} />
              <div className="k">Deposit</div>
              <div className="v">
                {inr(listing.deposit)}
                <br />
                <span className="tiny">refundable</span>
              </div>
            </div>
            <div className="tile">
              <Icon name="box" size={18} />
              <div className="k">Condition</div>
              <div className="v">{listing.condition}</div>
            </div>
          </div>

          <h2 className="mt24" style={{ fontSize: 15 }}>
            About this item
          </h2>
          <p className="sub mt8">{listing.description}</p>
          {listing.tags.length ? (
            <ul className="tags">
              {listing.tags.map((t) => (
                <li className="tag" key={t}>
                  {t}
                </li>
              ))}
            </ul>
          ) : null}

          {owner ? (
            <>
              <h2 className="mt24" style={{ fontSize: 15 }}>
                Why you can trust this exchange
              </h2>
              <div className="trust mt12">
                <ul>
                  {owner.verification.email ? (
                    <li>
                      <Icon name="check" size={16} color="var(--success)" /> Email verified
                    </li>
                  ) : null}
                  <li>
                    <Icon name="star" size={16} fill="var(--star)" color="var(--star)" strokeWidth={1} />
                    {owner.ratingAsLender != null
                      ? `${owner.ratingAsLender} lender rating from ${owner.lenderReviewCount} reviews`
                      : "New to BorrowHere as a lender"}
                  </li>
                  <li>
                    <Icon name="swap" size={16} /> {owner.completedExchanges} completed exchanges,{" "}
                    {owner.completedLends} completed lends
                  </li>
                  <li>
                    <Icon name="cam" size={16} /> Two-sided condition and return verification
                  </li>
                </ul>
              </div>
            </>
          ) : null}

          <div className="sec-head" style={{ padding: "24px 0 0" }}>
            <h2 style={{ fontSize: 15 }}>Reviews of {ownerFirst}</h2>
            {reviews.length && !mine ? (
              <Link href={`/people/${listing.ownerId}`} className="link">
                See all
              </Link>
            ) : null}
          </div>
          {reviews.length ? (
            <div className="stack" style={{ padding: "12px 0 0" }}>
              {reviews.slice(0, 2).map((r) => (
                <ReviewCard key={r.id} review={r} />
              ))}
            </div>
          ) : (
            <p className="tiny mt8">No reviews yet. Reviews appear after the first completed exchange.</p>
          )}

          <div className="mt16">
            <SafetyCard />
          </div>
          {!mine && account ? (
            <div className="mt12">
              <ReportSheet kind="listing" listingId={listing.id} label="Report listing" />
            </div>
          ) : null}
        </div>

        <div className="actionbar">
          {mine ? (
            <>
              <Link href={`${listingPath(listing)}/edit`} className="btn btn-ghost">
                Edit
              </Link>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmOpen(true)}>
                Remove
              </button>
              <Link href="/activity?tab=lending" className="btn btn-primary">
                See requests
              </Link>
            </>
          ) : (
            <>
              <Link
                href={
                  account
                    ? `/messages/${listing.ownerId}`
                    : `/login?next=${encodeURIComponent(`/messages/${listing.ownerId}`)}`
                }
                className="btn btn-ghost half"
              >
                <Icon name="chat" size={18} /> Message
              </Link>
              {openRequest ? (
                <Link href={`/requests/${openRequest.id}`} className="btn btn-primary">
                  View your request
                </Link>
              ) : (
                <Link
                  href={account ? requestHref : `/login?next=${encodeURIComponent(requestHref)}`}
                  className="btn btn-primary"
                >
                  Request to borrow
                </Link>
              )}
            </>
          )}
        </div>
      </div>

      <ConfirmSheet
        open={confirmOpen}
        title="Remove this listing?"
        body="People won't be able to find or request it any more. Pending requests for it will be declined."
        confirmLabel="Remove listing"
        danger
        onConfirm={() => void onRemove()}
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  );
}

function Gallery({ listing }: { listing: Listing }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);
  const [index, setIndex] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const panes = listing.images.length
    ? listing.images.map((img, i) => ({ key: img.src.slice(-24) + i, image: img, cls: "" }))
    : ["", "alt1", "alt2"].map((cls) => ({ key: cls || "base", image: undefined, cls }));
  const count = panes.length;

  const go = (next: number) => {
    const track = trackRef.current;
    if (!track) return;
    const i = Math.max(0, Math.min(count - 1, next));
    track.scrollTo({ left: i * track.clientWidth, behavior: "smooth" });
  };

  const lightboxGo = (next: number) => {
    if (!listing.images.length) return;
    setLightboxIndex((next + listing.images.length) % listing.images.length);
  };

  useEffect(() => {
    if (lightboxIndex === null) return;
    const previousOverflow = document.body.style.overflow;
    const imageCount = listing.images.length;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightboxIndex(null);
      if (event.key === "ArrowLeft") {
        setLightboxIndex((current) =>
          current === null || !imageCount ? current : (current - 1 + imageCount) % imageCount,
        );
      }
      if (event.key === "ArrowRight") {
        setLightboxIndex((current) => (current === null || !imageCount ? current : (current + 1) % imageCount));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [lightboxIndex, listing.images.length]);

  return (
    <div className="gallery">
      <div className="float-bar">
        <BackButton className="icon-btn" size={20} />
        <div className="group">
          <FavoriteButton listingId={listing.id} name={listing.name} variant="icon" />
          <button
            type="button"
            className="icon-btn"
            aria-label="Share"
            onClick={() => shareLink(listing.name, listingPath(listing))}
          >
            <Icon name="share" size={17} />
          </button>
        </div>
      </div>
      <div
        ref={trackRef}
        className="track"
        tabIndex={0}
        role="region"
        aria-roledescription="carousel"
        aria-label={`${listing.name} images`}
        onScroll={(e) => {
          const t = e.currentTarget;
          setIndex(Math.round(t.scrollLeft / Math.max(1, t.clientWidth)));
        }}
      >
        {panes.map((p, i) => (
          <div key={p.key} className={`pane ${p.cls}`} aria-label={`${i + 1} of ${count}`} role="group">
            {p.image ? (
              <button
                type="button"
                className="gallery-open"
                aria-label={`Open photo ${i + 1} of ${listing.name}`}
                onClick={() => setLightboxIndex(i)}
              >
                <ListingMedia
                  image={p.image}
                  art={listing.art}
                  alt={`${listing.name}, photo ${i + 1}`}
                  sizes="(min-width: 1024px) 620px, 100vw"
                  priority={i === 0}
                />
              </button>
            ) : (
              <ListingMedia
                art={listing.art}
                alt={listing.name}
                sizes="(min-width: 1024px) 620px, 100vw"
                priority={i === 0}
              />
            )}
          </div>
        ))}
      </div>
      {count > 1 ? (
        <>
          <button
            type="button"
            className="icon-btn gallery-nav prev"
            aria-label="Previous image"
            onClick={() => go(index - 1)}
            disabled={index === 0}
          >
            <Icon name="back" size={18} />
          </button>
          <button
            type="button"
            className="icon-btn gallery-nav next"
            aria-label="Next image"
            onClick={() => go(index + 1)}
            disabled={index === count - 1}
          >
            <Icon name="chev" size={18} />
          </button>
          <span className="count" aria-hidden="true">
            {index + 1}/{count}
          </span>
        </>
      ) : null}

      {lightboxIndex !== null && listing.images[lightboxIndex] ? (
        <div
          className="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`${listing.name} photo viewer`}
          onClick={() => setLightboxIndex(null)}
          onTouchStart={(event) => {
            touchStartX.current = event.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(event) => {
            const startX = touchStartX.current;
            const endX = event.changedTouches[0]?.clientX;
            touchStartX.current = null;
            if (startX == null || endX == null || Math.abs(endX - startX) < 45) return;
            lightboxGo(lightboxIndex + (endX < startX ? 1 : -1));
          }}
        >
          <button
            type="button"
            className="icon-btn lightbox-close"
            aria-label="Close photo viewer"
            onClick={() => setLightboxIndex(null)}
          >
            <Icon name="x" size={20} />
          </button>
          <div className="lightbox-stage" onClick={(event) => event.stopPropagation()}>
            <ListingMedia
              image={listing.images[lightboxIndex]}
              art={listing.art}
              alt={`${listing.name}, enlarged photo ${lightboxIndex + 1}`}
              sizes="96vw"
              priority
            />
          </div>
          {listing.images.length > 1 ? (
            <>
              <button
                type="button"
                className="icon-btn lightbox-nav prev"
                aria-label="Previous photo"
                onClick={(event) => {
                  event.stopPropagation();
                  lightboxGo(lightboxIndex - 1);
                }}
              >
                <Icon name="back" size={20} />
              </button>
              <button
                type="button"
                className="icon-btn lightbox-nav next"
                aria-label="Next photo"
                onClick={(event) => {
                  event.stopPropagation();
                  lightboxGo(lightboxIndex + 1);
                }}
              >
                <Icon name="chev" size={20} />
              </button>
              <span className="lightbox-count" aria-hidden="true">
                {lightboxIndex + 1}/{listing.images.length}
              </span>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="screen wide detail" role="status" aria-label="Loading item">
      <div className="gallery">
        <div className="sk" style={{ aspectRatio: "1 / 0.86", borderRadius: 0 }} />
      </div>
      <div className="sheet">
        <div className="pad">
          <div className="sk" style={{ height: 26, width: "70%" }} />
          <div className="sk mt12" style={{ height: 24, width: "35%" }} />
          <div className="sk mt24" style={{ height: 72 }} />
          <div className="sk mt16" style={{ height: 90 }} />
        </div>
      </div>
    </div>
  );
}
