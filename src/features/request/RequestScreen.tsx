"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { Field, fieldA11y } from "@/components/forms/Field";
import { TitleBar } from "@/components/layout/TopBars";
import { ListingMedia } from "@/components/listings/ListingMedia";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { apiRequest } from "@/lib/api/client";
import { addDays, daysBetween, todayISO } from "@/lib/dates";
import { firstName, inr, plural } from "@/lib/format";
import { calculateBorrowCost } from "@/lib/pricing";
import { listingPath } from "@/lib/listing-slug";
import { createRequest } from "@/lib/store/actions";
import { mergeState, useAppState } from "@/lib/store/store";
import { getListing, getUser, pendingRequestFor } from "@/lib/store/selectors";
import { toast } from "@/lib/toast";
import type { Account, Listing, PublicUser } from "@/lib/types";
import { LIMITS, hasErrors, validateBorrowDates } from "@/lib/validation";

export function RequestScreen({ id }: { id: string }) {
  return (
    <RequireAuth
      header={<TitleBar title="Request to borrow" fallback={`/items/${id}`} />}
      title="Log in to request this item"
      body="Owners only see requests from members, so they know who they're lending to."
    >
      {(account) => <RequestGate id={id} account={account} />}
    </RequireAuth>
  );
}

function RequestGate({ id, account }: { id: string; account: Account }) {
  const state = useAppState();
  const listing = getListing(state, id);
  const header = <TitleBar title="Request to borrow" fallback={`/items/${id}`} />;
  const [loading, setLoading] = useState(!listing);

  useEffect(() => {
    if (listing) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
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
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id, listing, state.location]);

  if (!listing) {
    if (loading)
      return (
        <div className="screen narrow">
          {header}
          <p className="tiny pad">Loading item…</p>
        </div>
      );
    return (
      <div className="screen narrow">
        {header}
        <EmptyState
          headingLevel={1}
          title="This item isn't available"
          body="The owner may have removed it."
          action={{ label: "Find something nearby", href: "/search" }}
        />
      </div>
    );
  }
  if (listing.ownerId === account.id) {
    return (
      <div className="screen narrow">
        {header}
        <EmptyState
          headingLevel={1}
          title="This is your item"
          body="You can see requests from other people under Activity."
          action={{ label: "See requests", href: "/activity?tab=lending" }}
        />
      </div>
    );
  }
  const existing = pendingRequestFor(state, listing.id, account.id);
  if (existing) {
    return (
      <div className="screen narrow">
        {header}
        <EmptyState
          headingLevel={1}
          icon="swap"
          title="You've already asked for this"
          body="Your request is still open. You can follow it or message the owner."
          action={{ label: "View your request", href: `/requests/${existing.id}` }}
        />
      </div>
    );
  }
  return <RequestForm listing={listing} />;
}

function RequestForm({ listing }: { listing: Listing }) {
  const router = useRouter();
  const state = useAppState();
  const owner = getUser(state, listing.ownerId);
  const ownerFirst = owner ? firstName(owner.name) : "the owner";

  const [start, setStart] = useState(() => todayISO(1));
  const [end, setEnd] = useState(() => todayISO(3));
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const dateErrors = validateBorrowDates(start, end);
  const days = dateErrors.start || dateErrors.end ? 0 : daysBetween(start, end);
  const cost = calculateBorrowCost(listing.pricePerDay, listing.deposit, days);
  const messageError =
    message.length > LIMITS.messageMax ? `Keep your message under ${LIMITS.messageMax} characters.` : undefined;

  const onStartChange = (value: string) => {
    setStart(value);
    if (value && end <= value) setEnd(addDays(value, 2));
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (hasErrors(dateErrors) || messageError) {
      toast(dateErrors.end ?? dateErrors.start ?? messageError ?? "Check the highlighted fields");
      event.currentTarget.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
      return;
    }
    setSubmitting(true);
    const result = await createRequest({ listingId: listing.id, startDate: start, endDate: end, message });
    if (!result.ok) {
      setSubmitting(false);
      toast(result.error);
      return;
    }
    router.replace(`/requests/${result.value.id}?sent=1`);
  };

  return (
    <div className="screen narrow fade">
      <TitleBar title="Request to borrow" fallback={listingPath(listing)} />
      <form onSubmit={(event) => void onSubmit(event)} noValidate>
        <div className="pad">
          <div className="panel item-summary">
            <div className="mthumb s64">
              <ListingMedia image={listing.images[0]} art={listing.art} alt={listing.name} sizes="64px" />
            </div>
            <div className="meta">
              <div className="title">{listing.name}</div>
              <div className="price-sm" style={{ fontWeight: 800, marginTop: 3 }}>
                {inr(listing.pricePerDay)} <small>/ day</small>
              </div>
              {owner ? (
                <div className="tiny mt8 inline-icon">
                  <Avatar id={owner.id} name={owner.name} size="s" /> By {owner.name}
                </div>
              ) : null}
            </div>
          </div>

          <fieldset style={{ border: 0, padding: 0, margin: "24px 0 0" }}>
            <legend className="inline-icon strong" style={{ fontSize: 15 }}>
              <Icon name="cal" size={16} /> Select dates
            </legend>
            <div className="two mt12">
              <div>
                <label className="small-label" htmlFor="d-start">
                  Pick up
                </label>
                <input
                  className="input"
                  type="date"
                  value={start}
                  min={todayISO()}
                  onChange={(e) => onStartChange(e.target.value)}
                  {...fieldA11y("d-start", dateErrors.start)}
                />
              </div>
              <div>
                <label className="small-label" htmlFor="d-end">
                  Return
                </label>
                <input
                  className="input"
                  type="date"
                  value={end}
                  min={start ? addDays(start, 1) : todayISO(1)}
                  max={start ? addDays(start, LIMITS.maxBorrowDays) : undefined}
                  onChange={(e) => setEnd(e.target.value)}
                  {...fieldA11y("d-end", dateErrors.end)}
                />
              </div>
            </div>
            {dateErrors.start ? (
              <p className="errmsg" id="d-start-error">
                {dateErrors.start}
              </p>
            ) : null}
            {dateErrors.end ? (
              <p className="errmsg" id="d-end-error">
                {dateErrors.end}
              </p>
            ) : null}
          </fieldset>

          <section className="cost mt16" aria-labelledby="cost-head" aria-live="polite">
            <h2 id="cost-head">Cost breakdown</h2>
            <div className="line">
              <span className="lbl">Rental{days ? ` (${inr(listing.pricePerDay)} × ${plural(days, "day")})` : ""}</span>
              <b>{inr(cost.rental)}</b>
            </div>
            <div className="line">
              <span className="lbl">Refundable deposit</span>
              <b>{inr(cost.deposit)}</b>
            </div>
            <div className="line total">
              <span>Total at handover</span>
              <span>{inr(cost.total)}</span>
            </div>
            <p className="refund">
              {inr(cost.deposit)} comes back to you after you return the item in good condition. You can settle by UPI
              or cash when you meet.
            </p>
          </section>

          <Field
            id="req-msg"
            label={`Add a message to ${ownerFirst}`}
            hint="(optional)"
            error={messageError}
            note={
              <p className="counter">
                {message.length}/{LIMITS.messageMax}
              </p>
            }
          >
            <textarea
              className="input"
              placeholder="Hi! I'd like to borrow this for a college project. Is it available?"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              {...fieldA11y("req-msg", messageError)}
            />
          </Field>

          <div className="trust mt16">
            <ul>
              <li>
                <Icon name="shield" size={16} /> Both profiles are verified
              </li>
              <li>
                <Icon name="users" size={16} /> You meet and exchange in person
              </li>
              <li>
                <Icon name="cam" size={16} /> Take photos before and after
              </li>
              <li>
                <Icon name="star" size={16} /> You both rate each other afterwards
              </li>
            </ul>
          </div>
        </div>
        <div className="actionbar">
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Sending…" : "Send request"}
          </button>
        </div>
        <p
          className="tiny center inline-icon"
          style={{ padding: "0 var(--pad) 20px", justifyContent: "center", width: "100%" }}
        >
          <Icon name="shield" size={12} /> No payment now. You settle with {ownerFirst} at handover.
        </p>
      </form>
    </div>
  );
}
