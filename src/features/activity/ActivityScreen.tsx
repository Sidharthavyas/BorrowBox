"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { PlainBar } from "@/components/layout/TopBars";
import { RequestCard } from "@/components/requests/RequestCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { apiRequest } from "@/lib/api/client";
import { mergeState, useAppState } from "@/lib/store/store";
import { requestsFor } from "@/lib/store/selectors";
import type { Account, BorrowRequest, PublicUser } from "@/lib/types";

type Tab = "borrowing" | "lending";

export function ActivityScreen({ initialTab }: { initialTab: Tab }) {
  return (
    <RequireAuth
      header={<PlainBar title="Your exchanges" />}
      title="Log in to see your exchanges"
      body="Track things you're borrowing and requests for things you lend."
    >
      {(account) => <Activity account={account} initialTab={initialTab} />}
    </RequireAuth>
  );
}

function Activity({ account, initialTab }: { account: Account; initialTab: Tab }) {
  const state = useAppState();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");
  const { borrowing, lending } = requestsFor(state, account.id);
  const list = tab === "borrowing" ? borrowing : lending;

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<{ items: BorrowRequest[]; users: Record<string, PublicUser>; nextCursor: string | null }>(
      "/api/requests?limit=50",
      { cache: "no-store", signal: controller.signal },
    )
      .then((data) => {
        setNextCursor(data.nextCursor);
        setLoadError("");
        mergeState((current) => ({
          ...current,
          accounts: {
            ...current.accounts,
            ...Object.fromEntries(
              Object.entries(data.users).map(([id, user]) => [id, { ...user, email: "", phone: "" }]),
            ),
          },
          requests: data.items,
        }));
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : "Activity could not be refreshed.");
        }
      });
    return () => controller.abort();
  }, [account.id]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setLoadError("");
    try {
      const data = await apiRequest<{
        items: BorrowRequest[];
        users: Record<string, PublicUser>;
        nextCursor: string | null;
      }>(`/api/requests?limit=50&cursor=${encodeURIComponent(nextCursor)}`, { cache: "no-store" });
      setNextCursor(data.nextCursor);
      mergeState((current) => {
        const existingIds = new Set(current.requests.map((item) => item.id));
        return {
          ...current,
          accounts: {
            ...current.accounts,
            ...Object.fromEntries(
              Object.entries(data.users).map(([id, user]) => [id, { ...user, email: "", phone: "" }]),
            ),
          },
          requests: [...current.requests, ...data.items.filter((item) => !existingIds.has(item.id))],
        };
      });
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Older activity could not be loaded.");
    } finally {
      setLoadingMore(false);
    }
  };

  const select = (next: Tab) => {
    setTab(next);
    window.history.replaceState(null, "", next === "lending" ? "/activity?tab=lending" : "/activity");
  };

  const pendingIncoming = lending.filter((r) => r.status === "pending").length;

  return (
    <div className="screen narrow fade">
      <PlainBar title="Your exchanges" />
      <div className="tabs" role="tablist" aria-label="Exchanges">
        {(["borrowing", "lending"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            id={`tab-${t}`}
            aria-selected={tab === t}
            aria-controls="activity-panel"
            tabIndex={tab === t ? 0 : -1}
            onClick={() => select(t)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                const other = t === "borrowing" ? "lending" : "borrowing";
                select(other);
                document.getElementById(`tab-${other}`)?.focus();
              }
            }}
          >
            {t === "borrowing" ? "Borrowing" : `Lending${pendingIncoming ? ` (${pendingIncoming})` : ""}`}
          </button>
        ))}
      </div>
      <div id="activity-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="stack">
        {list.length ? (
          list.map((r) => <RequestCard key={r.id} request={r} viewerId={account.id} />)
        ) : tab === "borrowing" ? (
          <EmptyState
            title="No borrow requests yet"
            body="When you request something, you can track it here."
            action={{ label: "Find something nearby", href: "/search" }}
          />
        ) : (
          <EmptyState
            title="No one has asked yet"
            body="Share something you own and requests will show up here."
            action={{ label: "Share something", href: "/list" }}
          />
        )}
      </div>
      <div className="pad mt16 btn-stack">
        {nextCursor ? (
          <button type="button" className="btn btn-ghost" disabled={loadingMore} onClick={() => void loadMore()}>
            {loadingMore ? "Loading older activity…" : "Load older activity"}
          </button>
        ) : null}
        {loadError ? <p className="tiny center">{loadError}</p> : null}
        <Link href="/messages" className="btn btn-ghost">
          <Icon name="chat" size={18} /> Open messages
        </Link>
      </div>
    </div>
  );
}
