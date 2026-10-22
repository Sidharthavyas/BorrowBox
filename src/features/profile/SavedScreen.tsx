"use client";

import { useEffect, useState } from "react";
import { TitleBar } from "@/components/layout/TopBars";
import { ListingCard } from "@/components/listings/ListingCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { CardGridSkeleton } from "@/components/ui/Skeleton";
import { apiRequest } from "@/lib/api/client";
import { useSession } from "@/lib/store/hooks";
import { favoritesOf, getListing } from "@/lib/store/selectors";
import { mergeState } from "@/lib/store/store";
import type { Account, Listing, PublicUser } from "@/lib/types";

interface SavedPage {
  items: Listing[];
  users: Record<string, PublicUser>;
  favoriteIds: string[];
  nextCursor: string | null;
}

export function SavedScreen() {
  const { state, hydrated } = useSession();
  const me = state.session?.accountId ?? null;
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!hydrated || !me) return;
    const controller = new AbortController();
    setLoading(true);
    void apiRequest<SavedPage>("/api/profile/saved?limit=30", { cache: "no-store", signal: controller.signal })
      .then((data) => {
        setNextCursor(data.nextCursor);
        setLoadError("");
        mergeState((current) => ({
          ...current,
          accounts: {
            ...current.accounts,
            ...Object.fromEntries(
              Object.entries(data.users).map(([id, user]) => [id, { ...user, email: "", phone: "" } as Account]),
            ),
          },
          listings: [
            ...data.items,
            ...current.listings.filter((listing) => !data.items.some((incoming) => incoming.id === listing.id)),
          ],
          favorites: { ...current.favorites, [me]: data.favoriteIds },
        }));
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : "Saved items could not be loaded.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [hydrated, me]);

  const loadMore = async () => {
    if (!me || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    setLoadError("");
    try {
      const data = await apiRequest<SavedPage>(`/api/profile/saved?limit=30&cursor=${encodeURIComponent(nextCursor)}`, {
        cache: "no-store",
      });
      setNextCursor(data.nextCursor);
      mergeState((current) => {
        const saved = current.favorites[me] ?? [];
        return {
          ...current,
          accounts: {
            ...current.accounts,
            ...Object.fromEntries(
              Object.entries(data.users).map(([id, user]) => [id, { ...user, email: "", phone: "" } as Account]),
            ),
          },
          listings: [
            ...data.items,
            ...current.listings.filter((listing) => !data.items.some((incoming) => incoming.id === listing.id)),
          ],
          favorites: {
            ...current.favorites,
            [me]: [...saved, ...data.favoriteIds.filter((id) => !saved.includes(id))],
          },
        };
      });
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "More saved items could not be loaded.");
    } finally {
      setLoadingMore(false);
    }
  };

  const items = hydrated
    ? favoritesOf(state)
        .map((id) => getListing(state, id))
        .filter((listing): listing is Listing => Boolean(listing))
    : [];

  return (
    <div className="screen wide">
      <TitleBar title="Saved items" fallback="/profile" />
      {!hydrated || loading ? (
        <CardGridSkeleton />
      ) : !me ? (
        <EmptyState
          icon="heart"
          title="Log in to see saved items"
          body="Saved items are kept securely with your BorrowHere account."
          action={{ label: "Log in", href: "/login?next=%2Fprofile%2Fsaved" }}
        />
      ) : items.length ? (
        <>
          <div className="grid">
            {items.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
          {nextCursor ? (
            <div className="pad center mt16">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={loadingMore}
                onClick={() => void loadMore()}
              >
                {loadingMore ? "Loading more…" : "Load more saved items"}
              </button>
              {loadError ? <p className="tiny mt8">{loadError}</p> : null}
            </div>
          ) : loadError ? (
            <p className="tiny center pad">{loadError}</p>
          ) : null}
        </>
      ) : (
        <>
          <EmptyState
            icon="heart"
            title="No saved items"
            body="Save things you might need later and find them here."
            action={{ label: "Explore nearby", href: "/search" }}
          />
          {loadError ? <p className="tiny center pad">{loadError}</p> : null}
        </>
      )}
    </div>
  );
}
