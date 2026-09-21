"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { TitleBar } from "@/components/layout/TopBars";
import { ListingMedia } from "@/components/listings/ListingMedia";
import { SafetyCard } from "@/components/listings/SafetyCard";
import { ExchangeSafetyPanel } from "@/components/requests/ExchangeSafetyPanel";
import { RequestCard, StatusPill } from "@/components/requests/RequestCard";
import { ReviewComposer } from "@/components/requests/ReviewComposer";
import { DisputePanel } from "@/components/safety/DisputePanel";
import { ReportSheet } from "@/components/safety/ReportSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { apiRequest } from "@/lib/api/client";
import { formatShortDate } from "@/lib/dates";
import { firstName, inr, plural } from "@/lib/format";
import { getUser } from "@/lib/store/selectors";
import { mergeState, useAppState } from "@/lib/store/store";
import type { Account, BorrowRequest, PublicUser } from "@/lib/types";

const NEXT_STEP: Record<BorrowRequest["status"], (name: string, incoming: boolean) => string> = {
  pending: (n, incoming) =>
    incoming ? `Accept or decline ${n}'s request.` : `${n} will review your request and reply soon.`,
  accepted: (n, incoming) =>
    incoming
      ? `When the item is ready, start the handover. ${n} will confirm its condition and receive a one-time PIN.`
      : `Message ${n} to agree a public place and time. The lender starts the verified handover.`,
  ready_for_pickup: (n, incoming) =>
    incoming
      ? `Wait for ${n} to confirm the condition, then enter the one-time PIN they receive.`
      : `Confirm the item condition here and give the one-time PIN to ${n} in person.`,
  borrowed: (n, incoming) =>
    incoming ? `${n} currently has the item.` : `When you return the item to ${n}, start the verified return here.`,
  return_pending: (n, incoming) =>
    incoming
      ? `Enter the return PIN after you physically receive the item.`
      : `${n} will verify the return. If there is no response or dispute, the exchange can auto-complete after the confirmation window.`,
  completed: () => "This exchange is complete. Reviews are published together, or after the review window expires.",
  declined: (n, incoming) =>
    incoming ? "You declined this request." : `${n} can't lend it this time. Plenty of other things are shared nearby.`,
  cancelled: () => "This request was cancelled.",
  expired: () => "This request expired before it was accepted.",
};

export function RequestStatusScreen({ id, sent }: { id: string; sent: boolean }) {
  return (
    <RequireAuth
      header={<TitleBar title="Request" fallback="/activity" />}
      title="Log in to see this request"
      body="Requests are only visible to the borrower and the owner."
    >
      {(account) => <Status id={id} sent={sent} account={account} />}
    </RequireAuth>
  );
}

function Status({ id, sent, account }: { id: string; sent: boolean; account: Account }) {
  const state = useAppState();
  const request = state.requests.find(
    (item) => item.id === id && (item.borrowerId === account.id || item.ownerId === account.id),
  );
  const [loading, setLoading] = useState(!request);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (request) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    void apiRequest<{ request: BorrowRequest; users: Record<string, PublicUser> }>(`/api/requests/${id}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((data) => {
        mergeState((current) => ({
          ...current,
          requests: [data.request, ...current.requests.filter((item) => item.id !== data.request.id)],
          accounts: {
            ...current.accounts,
            ...Object.fromEntries(
              Object.entries(data.users).map(([userId, user]) => [userId, { ...user, email: "", phone: "" }]),
            ),
          },
        }));
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : "Request could not be loaded.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id, request]);

  if (!request) {
    if (loading) {
      return (
        <div className="screen narrow">
          <TitleBar title="Request" fallback="/activity" />
          <p className="tiny pad">Loading request…</p>
        </div>
      );
    }
    return (
      <div className="screen narrow">
        <TitleBar title="Request" fallback="/activity" />
        <EmptyState
          headingLevel={1}
          title="Request unavailable"
          body={loadError || "This request may not exist or may belong to another account."}
          action={{ label: "See my requests", href: "/activity" }}
        />
      </div>
    );
  }

  const incoming = request.ownerId === account.id;
  const other = getUser(state, incoming ? request.borrowerId : request.ownerId);
  const otherFirst = other ? firstName(other.name) : "They";

  if (sent && request.status === "pending" && !incoming) {
    return (
      <div className="screen narrow fade">
        <div className="success-wrap">
          <div className="tickcircle">
            <Icon name="check" size={40} />
          </div>
          <h1 style={{ fontSize: 24 }}>Request sent 🎉</h1>
          <p className="sub mt12">
            {otherFirst} will review your request and reply soon. You&apos;ll see it under Activity.
          </p>
          <div className="panel mt24">
            <div className="item-summary">
              <div className="mthumb s54">
                <ListingMedia
                  image={request.listingSnapshot.image}
                  art={request.listingSnapshot.art}
                  alt={request.listingSnapshot.name}
                  sizes="54px"
                />
              </div>
              <div className="meta">
                <div className="strong" style={{ fontSize: 14 }}>
                  {request.listingSnapshot.name}
                </div>
                <div className="tiny mt8">
                  {formatShortDate(request.startDate)} – {formatShortDate(request.endDate)} ·{" "}
                  {plural(request.days, "day")}
                </div>
              </div>
              <StatusPill status={request.status} />
            </div>
            <div className="divider" style={{ margin: "14px 0" }} />
            <div className="kv">
              <span className="muted">Rental</span>
              <b>{inr(request.rental)}</b>
            </div>
            <div className="kv">
              <span className="muted">Refundable deposit</span>
              <b>{inr(request.deposit)}</b>
            </div>
          </div>
        </div>
        <div className="pad mt24 btn-stack">
          <Link href="/activity" className="btn btn-primary">
            See my requests
          </Link>
          <Link href="/" className="btn btn-ghost">
            Keep browsing
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="screen narrow fade">
      <TitleBar title={incoming ? "Lending request" : "Borrow request"} fallback="/activity" />
      <div className="stack">
        <RequestCard request={request} viewerId={account.id} showMessage={false} />
        <div className="panel">
          <h2 style={{ fontSize: 15 }}>What happens next</h2>
          <p className="sub mt8" style={{ fontSize: 14 }}>
            {NEXT_STEP[request.status](otherFirst, incoming)}
          </p>
          <div className="divider" style={{ margin: "14px 0" }} />
          <div className="kv">
            <span className="muted">Dates</span>
            <b>
              {formatShortDate(request.startDate)} – {formatShortDate(request.endDate)}
            </b>
          </div>
          <div className="kv">
            <span className="muted">Rental ({plural(request.days, "day")})</span>
            <b>{inr(request.rental)}</b>
          </div>
          <div className="kv">
            <span className="muted">Refundable deposit</span>
            <b>{inr(request.deposit)}</b>
          </div>
          <div className="kv" style={{ borderTop: "1px solid var(--sage)", paddingTop: 10, marginTop: 10 }}>
            <span className="strong">Total at handover</span>
            <b>{inr(request.rental + request.deposit)}</b>
          </div>
          {request.message ? <p className="tiny mt12 req-msg">“{request.message}”</p> : null}
        </div>

        <ExchangeSafetyPanel request={request} viewerId={account.id} />

        <section className="panel">
          <h2 style={{ fontSize: 15 }}>Safety and support</h2>
          <p className="tiny mt8">
            Reports are private and reviewed manually. They do not automatically punish another person.
          </p>
          <div className="btn-row mt12">
            <ReportSheet kind="transaction" requestId={request.id} label="Report transaction" />
            {["accepted", "ready_for_pickup"].includes(request.status) ? (
              <ReportSheet kind="no_show" requestId={request.id} label="Report no-show" />
            ) : null}
          </div>
        </section>

        <DisputePanel request={request} viewerId={account.id} />
        {request.status === "completed" ? <ReviewComposer requestId={request.id} otherName={otherFirst} /> : null}
        <SafetyCard />
      </div>
    </div>
  );
}
