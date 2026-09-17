"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { TitleBar } from "@/components/layout/TopBars";
import { ListingRow } from "@/components/listings/ListingRow";
import { ReviewCard } from "@/components/listings/ReviewCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { ScreenSkeleton } from "@/components/ui/Skeleton";
import { apiRequest } from "@/lib/api/client";
import { firstName } from "@/lib/format";
import { mergeState } from "@/lib/store/store";
import { useSession } from "@/lib/store/hooks";
import { allListings, getUser } from "@/lib/store/selectors";
import type { Listing, PublicUser, Review } from "@/lib/types";
import { ProfileHeader } from "./ProfileHeader";

export function OwnerScreen({ id }: { id: string }) {
  const router = useRouter();
  const { state, hydrated, account } = useSession();
  const user = getUser(state, id);
  const items = useMemo(() => allListings(state).filter((l) => l.ownerId === id), [state, id]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(!user);

  useEffect(() => {
    if (account?.id === id) router.replace("/profile");
  }, [account, id, router]);

  useEffect(() => {
    if (!hydrated || account?.id === id) return;
    const controller = new AbortController();
    setLoading(true);
    void apiRequest<{ user: PublicUser; listings: Listing[]; reviews: Review[] }>(`/api/people/${id}`, {
      cache: "no-store",
      signal: controller.signal,
    }).then((data) => {
      setReviews(data.reviews);
      mergeState((current) => ({
        ...current,
        accounts: { ...current.accounts, [data.user.id]: { ...data.user, email: "", phone: "" } },
        listings: [
          ...data.listings,
          ...current.listings.filter((item) => !data.listings.some((incoming) => incoming.id === item.id)),
        ],
      }));
    }).catch(() => undefined).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [account?.id, hydrated, id]);

  if (!user) {
    if (!hydrated || loading) return <ScreenSkeleton />;
    return (
      <div className="screen narrow">
        <TitleBar title="Member" />
        <EmptyState
          headingLevel={1}
          icon="user"
          title="Member not found"
          body="This profile isn't available any more."
          action={{ label: "Back to home", href: "/" }}
        />
      </div>
    );
  }

  const first = firstName(user.name);
  const messageHref = account ? `/messages/${id}` : `/login?next=${encodeURIComponent(`/messages/${id}`)}`;

  return (
    <div className="screen wide fade">
      <TitleBar title={user.name} />
      <div className="profile-layout">
        <div className="pad">
          <ProfileHeader user={user} headingLevel={1} />
          {user.bio ? <p className="sub mt16">{user.bio}</p> : null}
          <Link href={messageHref} className="btn btn-ghost mt16">
            <Icon name="chat" size={18} /> Message {first}
          </Link>
        </div>
        <div>
          <section aria-labelledby="shares-head">
            <div className="sec-head">
              <h2 id="shares-head">Things {first} shares</h2>
            </div>
            {items.length ? (
              <div className="stack">
                {items.map((l) => (
                  <ListingRow key={l.id} listing={l} />
                ))}
              </div>
            ) : (
              <p className="sec-sub mt8">Nothing listed right now.</p>
            )}
          </section>
          <section aria-labelledby="reviews-head">
            <div className="sec-head">
              <h2 id="reviews-head">Reviews</h2>
            </div>
            {reviews.length ? (
              <div className="stack">
                {reviews.map((r) => (
                  <ReviewCard key={r.id} review={r} />
                ))}
              </div>
            ) : (
              <p className="sec-sub mt8">No reviews yet.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
