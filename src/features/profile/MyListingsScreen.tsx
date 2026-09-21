"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { TitleBar } from "@/components/layout/TopBars";
import { ListingRow } from "@/components/listings/ListingRow";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { apiRequest } from "@/lib/api/client";
import { mergeState } from "@/lib/store/store";
import type { Account, Listing } from "@/lib/types";

export function MyListingsScreen() {
  const header = <TitleBar title="My listings" fallback="/profile" />;
  return (
    <RequireAuth header={header} title="Log in to manage your listings" body="See and remove the things you've shared.">
      {(account) => <MyListingsBody account={account} header={header} />}
    </RequireAuth>
  );
}

function MyListingsBody({ account, header }: { account: Account; header: React.ReactNode }) {
  const [items, setItems] = useState<Listing[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<{ items: Listing[]; nextCursor: string | null }>("/api/profile/listings?limit=30", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((data) => {
        setItems(data.items);
        setNextCursor(data.nextCursor);
        setLoadError("");
        mergeState((current) => ({
          ...current,
          listings: [
            ...data.items,
            ...current.listings.filter((listing) => !data.items.some((incoming) => incoming.id === listing.id)),
          ],
        }));
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : "Your listings could not be loaded.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [account.id]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setLoadError("");
    try {
      const data = await apiRequest<{ items: Listing[]; nextCursor: string | null }>(
        `/api/profile/listings?limit=30&cursor=${encodeURIComponent(nextCursor)}`,
        { cache: "no-store" },
      );
      setItems((current) => [
        ...current,
        ...data.items.filter((incoming) => !current.some((listing) => listing.id === incoming.id)),
      ]);
      setNextCursor(data.nextCursor);
      mergeState((current) => ({
        ...current,
        listings: [
          ...data.items,
          ...current.listings.filter((listing) => !data.items.some((incoming) => incoming.id === listing.id)),
        ],
      }));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "More listings could not be loaded.");
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="screen narrow fade">
      {header}
      {loading ? (
        <p className="tiny pad">Loading your listings…</p>
      ) : items.length ? (
        <>
          <div className="stack">
            {items.map((listing) => (
              <ListingRow key={listing.id} listing={listing} />
            ))}
          </div>
          <div className="pad mt16 btn-stack">
            {nextCursor ? (
              <button type="button" className="btn btn-ghost" disabled={loadingMore} onClick={() => void loadMore()}>
                {loadingMore ? "Loading more…" : "Load more listings"}
              </button>
            ) : null}
            {loadError ? <p className="tiny center">{loadError}</p> : null}
            <Link href="/list" className="btn btn-ghost">
              <Icon name="plus" size={18} /> Share something else
            </Link>
          </div>
        </>
      ) : (
        <>
          <EmptyState
            title="Nothing listed yet"
            body="Lend something you already own to people nearby."
            action={{ label: "Share something", href: "/list" }}
          />
          {loadError ? <p className="tiny center pad">{loadError}</p> : null}
        </>
      )}
    </div>
  );
}
