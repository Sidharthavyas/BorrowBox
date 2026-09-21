"use client";

import Link from "next/link";
import { useState } from "react";
import { ListingMedia } from "@/components/listings/ListingMedia";
import { Icon } from "@/components/ui/Icon";
import { ConfirmSheet, Sheet } from "@/components/ui/Sheet";
import { formatShortDate } from "@/lib/dates";
import { firstName, inr } from "@/lib/format";
import { listingPath } from "@/lib/listing-slug";
import { acceptRequest, cancelRequest, declineRequest, markReadyForPickup } from "@/lib/store/actions";
import { useAppState } from "@/lib/store/store";
import { getListing, getUser } from "@/lib/store/selectors";
import { toast } from "@/lib/toast";
import type { BorrowRequest, RequestStatus } from "@/lib/types";

const LABEL: Record<RequestStatus, string> = {
  pending: "Pending",
  accepted: "Accepted",
  ready_for_pickup: "Ready for pickup",
  borrowed: "Borrowed",
  return_pending: "Return pending",
  completed: "Completed",
  declined: "Declined",
  cancelled: "Cancelled",
  expired: "Expired",
};

type RequestAction = (id: string) => Promise<{ ok: true; value: BorrowRequest } | { ok: false; error: string }>;

export function StatusPill({ status }: { status: RequestStatus }) {
  return <span className={`pill ${status}`}>{LABEL[status]}</span>;
}

export function RequestCard({
  request,
  viewerId,
  showMessage = true,
}: {
  request: BorrowRequest;
  viewerId: string;
  showMessage?: boolean;
}) {
  const state = useAppState();
  const incoming = request.ownerId === viewerId;
  const otherId = incoming ? request.borrowerId : request.ownerId;
  const other = getUser(state, otherId);
  const otherFirst = other ? firstName(other.name) : "them";
  const listing = getListing(state, request.listingId);
  const [confirm, setConfirm] = useState<null | "decline" | "cancel">(null);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);

  const run = async (fn: RequestAction, success: string) => {
    if (pending) return;
    setPending(true);
    const result = await fn(request.id);
    setPending(false);
    toast(result.ok ? success : result.error);
  };

  const doCancel = async () => {
    const postAcceptance = ["accepted", "ready_for_pickup"].includes(request.status);
    if (postAcceptance && reason.trim().length < 2) return toast("Add a brief cancellation reason.");
    setPending(true);
    const result = await cancelRequest(request.id, reason.trim() || undefined);
    setPending(false);
    if (result.ok) {
      setConfirm(null);
      setReason("");
      toast("Request cancelled");
    } else toast(result.error);
  };

  const thumb = (
    <ListingMedia
      image={request.listingSnapshot.image}
      art={request.listingSnapshot.art}
      alt={request.listingSnapshot.name}
      sizes="62px"
    />
  );
  const canCancel =
    request.status === "pending" ? !incoming : ["accepted", "ready_for_pickup"].includes(request.status);

  return (
    <article className="panel tight">
      <div className="req-top">
        {listing ? (
          <Link href={listingPath(listing)} className="mthumb s62" aria-label={`Open ${request.listingSnapshot.name}`}>
            {thumb}
          </Link>
        ) : (
          <div className="mthumb s62">{thumb}</div>
        )}
        <div className="meta">
          <h3 style={{ fontSize: 15 }}>
            <Link href={`/requests/${request.id}`}>{request.listingSnapshot.name}</Link>
          </h3>
          <div className="tiny" style={{ marginTop: 4 }}>
            {incoming ? `${other?.name ?? "Someone"} wants to borrow` : `From ${other?.name ?? "the owner"}`}
            {!listing ? " · Listing removed" : ""}
          </div>
          <div className="tiny" style={{ marginTop: 3 }}>
            {formatShortDate(request.startDate)} – {formatShortDate(request.endDate)} · {inr(request.rental)} +{" "}
            {inr(request.deposit)} deposit
          </div>
        </div>
        <StatusPill status={request.status} />
      </div>
      {showMessage && request.message ? <p className="tiny mt12 req-msg">“{request.message}”</p> : null}
      {request.cancellationReason ? (
        <p className="tiny mt12">
          <b>Cancellation reason:</b> {request.cancellationReason}
        </p>
      ) : null}
      <div className="btn-row mt12">
        {incoming && request.status === "pending" ? (
          <>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={pending}
              onClick={() => setConfirm("decline")}
            >
              Decline
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={pending}
              onClick={() => void run(acceptRequest, `Request accepted. Message ${otherFirst} to fix a time.`)}
            >
              Accept
            </button>
          </>
        ) : (
          <>
            <Link href={`/messages/${otherId}`} className="btn btn-ghost btn-sm">
              <Icon name="chat" size={16} /> Message
            </Link>
            {incoming && request.status === "accepted" ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={pending}
                onClick={() => void run(markReadyForPickup, "Handover started")}
              >
                Start handover
              </button>
            ) : null}
            {canCancel ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={pending}
                onClick={() => setConfirm("cancel")}
              >
                Cancel request
              </button>
            ) : null}
          </>
        )}
      </div>

      <ConfirmSheet
        open={confirm === "decline"}
        title={`Decline ${otherFirst}'s request?`}
        body={`${otherFirst} will see that you can't lend it this time.`}
        confirmLabel="Decline"
        danger
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          void run(declineRequest, "Request declined");
        }}
      />
      <Sheet open={confirm === "cancel"} title="Cancel this request?" onClose={() => setConfirm(null)}>
        <p className="sub">
          Accepted plans can change. The reason is stored with the transaction but is not published on either Trust
          Profile.
        </p>
        {["accepted", "ready_for_pickup"].includes(request.status) ? (
          <>
            <label className="small-label mt16" htmlFor={`cancel-reason-${request.id}`}>
              Reason
            </label>
            <textarea
              id={`cancel-reason-${request.id}`}
              className="input mt8"
              maxLength={300}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </>
        ) : null}
        <button type="button" className="btn btn-solid-danger mt16" disabled={pending} onClick={() => void doCancel()}>
          {pending ? "Cancelling…" : "Cancel request"}
        </button>
      </Sheet>
    </article>
  );
}
