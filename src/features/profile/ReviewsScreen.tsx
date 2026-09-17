"use client";

import { useEffect, useState } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { TitleBar } from "@/components/layout/TopBars";
import { ReviewCard } from "@/components/listings/ReviewCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { StarRow } from "@/components/ui/Rating";
import { apiRequest } from "@/lib/api/client";
import { plural } from "@/lib/format";
import type { Account, Review } from "@/lib/types";

export function ReviewsScreen() {
  const header = <TitleBar title="Reviews" fallback="/profile" />;
  return (
    <RequireAuth header={header} title="Log in to see your reviews" body="Reviews from people you've lent to and borrowed from show up here.">
      {(account) => <ReviewsBody account={account} header={header} />}
    </RequireAuth>
  );
}

function ReviewsBody({ account, header }: { account: Account; header: React.ReactNode }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<{ items: Review[]; nextCursor: string | null }>(`/api/reviews?subjectId=${encodeURIComponent(account.id)}&limit=20`, {
      cache: "no-store",
      signal: controller.signal,
    }).then((data) => {
      setReviews(data.items);
      setNextCursor(data.nextCursor);
    }).catch((error) => {
      if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : "Reviews could not be loaded.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [account.id]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setLoadError("");
    try {
      const data = await apiRequest<{ items: Review[]; nextCursor: string | null }>(
        `/api/reviews?subjectId=${encodeURIComponent(account.id)}&limit=20&cursor=${encodeURIComponent(nextCursor)}`,
        { cache: "no-store" },
      );
      setReviews((current) => [
        ...current,
        ...data.items.filter((incoming) => !current.some((review) => review.id === incoming.id)),
      ]);
      setNextCursor(data.nextCursor);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "More reviews could not be loaded.");
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="screen narrow fade">
      {header}
      {loading ? (
        <p className="tiny pad">Loading reviews…</p>
      ) : reviews.length && account.rating != null ? (
        <>
          <div className="pad" style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div className="rating-big">{account.rating}</div>
            <div>
              <StarRow rating={account.rating} />
              <div className="tiny mt8">
                {plural(reviews.length, "review")} · {plural(account.exchanges, "successful exchange")}
              </div>
            </div>
          </div>
          <div className="stack">
            {reviews.map((review) => <ReviewCard key={review.id} review={review} />)}
            {nextCursor ? (
              <button type="button" className="btn btn-ghost btn-sm" disabled={loadingMore} onClick={() => void loadMore()}>
                {loadingMore ? "Loading more…" : "Load more reviews"}
              </button>
            ) : null}
            {loadError ? <p className="tiny">{loadError}</p> : null}
          </div>
        </>
      ) : (
        <EmptyState
          icon="star"
          title="No reviews yet"
          body="After your first completed exchange, you and the other person can review each other."
          action={{ label: "Find something nearby", href: "/search" }}
        />
      )}
    </div>
  );
}
