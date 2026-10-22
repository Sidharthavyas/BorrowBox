"use client";

import { useState } from "react";
import { EvidencePicker } from "@/components/requests/EvidencePicker";
import { apiRequest } from "@/lib/api/client";
import { uploadedImageRefs } from "@/lib/images/refs";
import { inr } from "@/lib/format";
import { mergeState } from "@/lib/store/store";
import { toast } from "@/lib/toast";
import type { BorrowRequest, ListingImage } from "@/lib/types";

type ExchangeAction =
  | "confirm_pickup_condition"
  | "verify_handover_pin"
  | "start_return"
  | "verify_return_pin"
  | "confirm_deposit_given"
  | "confirm_deposit_received"
  | "confirm_deposit_returned"
  | "confirm_deposit_received_back";

export function ExchangeSafetyPanel({
  request,
  viewerId,
  onUpdate,
}: {
  request: BorrowRequest;
  viewerId: string;
  onUpdate?: (request: BorrowRequest) => void;
}) {
  const exchange = request.exchange;
  const owner = request.ownerId === viewerId;
  const borrower = request.borrowerId === viewerId;
  const [acknowledged, setAcknowledged] = useState(false);
  const [notes, setNotes] = useState("");
  const [accessories, setAccessories] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [existingDamage, setExistingDamage] = useState("");
  const [images, setImages] = useState<ListingImage[]>([]);
  const [pin, setPin] = useState("");
  const [issuedPin, setIssuedPin] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (
    !exchange ||
    !["accepted", "ready_for_pickup", "borrowed", "return_pending", "completed"].includes(request.status)
  )
    return null;

  const apply = async (action: ExchangeAction, payload: Record<string, unknown> = {}) => {
    if (busy) return;
    setBusy(true);
    try {
      const data = await apiRequest<{ request: BorrowRequest; pin?: string }>(`/api/requests/${request.id}/exchange`, {
        method: "PATCH",
        body: JSON.stringify({ action, ...payload }),
      });
      mergeState((state) => ({
        ...state,
        requests: state.requests.map((item) => (item.id === data.request.id ? data.request : item)),
      }));
      onUpdate?.(data.request);
      if (data.pin) setIssuedPin(data.pin);
      setPin("");
      toast(action.includes("deposit") ? "Confirmation recorded" : "Exchange updated");
    } catch (error) {
      toast(error instanceof Error ? error.message : "The exchange could not be updated.");
    } finally {
      setBusy(false);
    }
  };

  const conditionPayload = {
    condition: {
      acknowledged,
      notes: notes.trim(),
      accessories: accessories
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
      serialNumber: serialNumber.trim(),
      existingDamage: existingDamage.trim(),
    },
    evidence: uploadedImageRefs(images),
  };

  const conditionForm = (mode: "pickup" | "return") => (
    <div className="stack mt12" style={{ padding: 0 }}>
      <label className="check-row">
        <input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} />
        <span>
          {mode === "pickup" ? "I received the item in this condition." : "I am returning the item in this condition."}
        </span>
      </label>
      <label className="small-label">
        Condition notes
        <textarea
          className="input mt8"
          maxLength={500}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Optional notes about marks, wear or function"
        />
      </label>
      {exchange.riskTier !== "LOW" ? (
        <>
          <label className="small-label">
            Accessories <span className="hint">comma-separated</span>
            <input
              className="input mt8"
              maxLength={500}
              value={accessories}
              onChange={(event) => setAccessories(event.target.value)}
              placeholder="Charger, cable, case"
            />
          </label>
          <label className="small-label">
            Serial or model number <span className="hint">when relevant</span>
            <input
              className="input mt8"
              maxLength={120}
              value={serialNumber}
              onChange={(event) => setSerialNumber(event.target.value)}
            />
          </label>
          <label className="small-label">
            Existing damage
            <textarea
              className="input mt8"
              maxLength={500}
              value={existingDamage}
              onChange={(event) => setExistingDamage(event.target.value)}
            />
          </label>
        </>
      ) : null}
      <EvidencePicker
        images={images}
        onChange={setImages}
        label={exchange.riskTier === "HIGH" ? "Condition photos (at least 2)" : "Optional condition photos"}
      />
      <button
        type="button"
        className="btn btn-primary"
        disabled={busy || !acknowledged}
        onClick={() => void apply(mode === "pickup" ? "confirm_pickup_condition" : "start_return", conditionPayload)}
      >
        {busy
          ? "Saving…"
          : mode === "pickup"
            ? "Confirm condition & get handover PIN"
            : "Start return & get return PIN"}
      </button>
    </div>
  );

  const pinEntry = (mode: "handover" | "return") => (
    <div className="pin-card mt12">
      <label className="small-label" htmlFor={`${mode}-pin`}>
        {mode === "handover" ? "Handover PIN from borrower" : "Return PIN from borrower"}
      </label>
      <input
        id={`${mode}-pin`}
        className="input pin-input mt8"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={pin}
        onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))}
        placeholder="6-digit PIN"
      />
      <button
        type="button"
        className="btn btn-primary mt12"
        disabled={busy || pin.length !== 6}
        onClick={() => void apply(mode === "handover" ? "verify_handover_pin" : "verify_return_pin", { pin })}
      >
        {busy ? "Verifying…" : mode === "handover" ? "Verify handover" : "Confirm received & complete"}
      </button>
    </div>
  );

  return (
    <section className="panel" aria-labelledby={`exchange-safety-${request.id}`}>
      <div className="row-between">
        <h2 id={`exchange-safety-${request.id}`} style={{ fontSize: 15 }}>
          Exchange verification
        </h2>
        <span className="pill">{exchange.riskTier} risk</span>
      </div>
      <p className="tiny mt8">
        Both people must verify physical handover and return. BorrowHere does not hold the deposit.
      </p>
      {exchange.overdue ? (
        <p className="tiny mt8" style={{ color: "var(--danger)" }}>
          Return is overdue. This is visible only within the transaction, not as a public accusation.
        </p>
      ) : null}
      {exchange.hasOpenDispute ? <p className="tiny mt8">An open dispute pauses automatic completion.</p> : null}

      {issuedPin ? (
        <div className="pin-card mt12" role="status">
          <div className="small-label">Give this one-time PIN to the lender in person</div>
          <div className="pin-code">{issuedPin}</div>
          <div className="tiny">It expires shortly and is not stored in readable form.</div>
        </div>
      ) : null}

      {request.status === "ready_for_pickup" && borrower ? conditionForm("pickup") : null}
      {request.status === "ready_for_pickup" && owner && exchange.handover.confirmedAt ? pinEntry("handover") : null}
      {request.status === "ready_for_pickup" && owner && !exchange.handover.confirmedAt ? (
        <p className="tiny mt12">Waiting for the borrower to confirm item condition.</p>
      ) : null}
      {request.status === "borrowed" && borrower ? conditionForm("return") : null}
      {request.status === "borrowed" && owner ? (
        <p className="tiny mt12">The borrower has the item. They will start the verified return here.</p>
      ) : null}
      {request.status === "return_pending" && owner && exchange.returnVerification.confirmedAt
        ? pinEntry("return")
        : null}
      {request.status === "return_pending" && borrower ? (
        <p className="tiny mt12">
          Waiting for the lender to verify the return. If they do nothing and no dispute is open, it will auto-complete
          after the confirmation window.
        </p>
      ) : null}
      {request.status === "completed" ? <p className="tiny mt12">Handover and return are complete.</p> : null}

      {exchange.deposit.agreedAmount > 0 ? (
        <div className="mt16">
          <div className="divider" />
          <h3 style={{ fontSize: 14 }}>Direct deposit record · {inr(exchange.deposit.agreedAmount)}</h3>
          <p className="tiny mt8">Paid directly between participants. Each side confirms only their own action.</p>
          <div className="btn-row mt12">
            {borrower &&
            !exchange.deposit.borrowerGivenAt &&
            ["accepted", "ready_for_pickup", "borrowed", "return_pending"].includes(request.status) ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={busy}
                onClick={() => void apply("confirm_deposit_given")}
              >
                I gave the deposit
              </button>
            ) : null}
            {owner &&
            !exchange.deposit.lenderReceivedAt &&
            ["accepted", "ready_for_pickup", "borrowed", "return_pending"].includes(request.status) ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={busy}
                onClick={() => void apply("confirm_deposit_received")}
              >
                I received the deposit
              </button>
            ) : null}
            {owner && !exchange.deposit.lenderReturnedAt && ["return_pending", "completed"].includes(request.status) ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={busy}
                onClick={() => void apply("confirm_deposit_returned")}
              >
                I returned the deposit
              </button>
            ) : null}
            {borrower &&
            !exchange.deposit.borrowerReceivedAt &&
            ["return_pending", "completed"].includes(request.status) ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={busy}
                onClick={() => void apply("confirm_deposit_received_back")}
              >
                I received it back
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
