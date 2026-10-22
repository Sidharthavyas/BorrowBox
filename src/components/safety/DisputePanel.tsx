"use client";

import { useEffect, useState } from "react";
import { EvidencePicker } from "@/components/requests/EvidencePicker";
import { apiRequest } from "@/lib/api/client";
import { uploadedImageRefs } from "@/lib/images/refs";
import { toast } from "@/lib/toast";
import type { BorrowRequest, Dispute, ListingImage } from "@/lib/types";

const TYPES = [
  ["damaged_item", "Damaged item"],
  ["item_not_returned", "Item not returned"],
  ["missing_accessory", "Missing accessory"],
  ["deposit_not_returned", "Deposit not returned"],
  ["different_from_listing", "Significantly different from listing"],
  ["no_show", "No-show"],
  ["other", "Other issue"],
] as const;

export function DisputePanel({ request, viewerId }: { request: BorrowRequest; viewerId: string }) {
  const [dispute, setDispute] = useState<Dispute | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [type, setType] = useState("damaged_item");
  const [description, setDescription] = useState("");
  const [response, setResponse] = useState("");
  const [amount, setAmount] = useState("");
  const [evidence, setEvidence] = useState<ListingImage[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<{ items: Dispute[] }>(`/api/disputes?requestId=${encodeURIComponent(request.id)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((data) => setDispute(data.items[0] ?? null))
      .catch(() => undefined)
      .finally(() => {
        if (!controller.signal.aborted) setLoaded(true);
      });
    return () => controller.abort();
  }, [request.id]);

  if (!loaded || !request.exchange) return null;
  const eligible = ["accepted", "ready_for_pickup", "borrowed", "return_pending", "completed"].includes(request.status);

  const open = async () => {
    if (description.trim().length < 10) return toast("Add enough detail for a fair manual review.");
    setBusy(true);
    try {
      const data = await apiRequest<{ dispute: Dispute }>("/api/disputes", {
        method: "POST",
        body: JSON.stringify({
          requestId: request.id,
          type,
          description,
          requestedAmount: amount ? Number(amount) : null,
          evidence: uploadedImageRefs(evidence),
        }),
      });
      setDispute(data.dispute);
      toast("Dispute opened for manual review");
    } catch (error) {
      toast(error instanceof Error ? error.message : "The dispute could not be opened.");
    } finally {
      setBusy(false);
    }
  };

  const act = async (action: "respond" | "withdraw") => {
    if (!dispute) return;
    if (action === "respond" && response.trim().length < 2) return toast("Add your response first.");
    setBusy(true);
    try {
      const data = await apiRequest<{ dispute: Dispute }>(`/api/disputes/${dispute.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action, response, evidence: uploadedImageRefs(evidence) }),
      });
      setDispute(data.dispute);
      toast(action === "respond" ? "Response recorded" : "Dispute withdrawn");
    } catch (error) {
      toast(error instanceof Error ? error.message : "The dispute could not be updated.");
    } finally {
      setBusy(false);
    }
  };

  if (dispute) {
    const canRespond =
      dispute.otherParty === viewerId &&
      ["open", "awaiting_response"].includes(dispute.status) &&
      !dispute.responseText;
    const canWithdraw =
      dispute.openedBy === viewerId && ["open", "awaiting_response", "under_review"].includes(dispute.status);
    return (
      <section className="panel">
        <div className="row-between">
          <h2 style={{ fontSize: 15 }}>Dispute</h2>
          <span className="pill">{dispute.status.replaceAll("_", " ")}</span>
        </div>
        <p className="tiny mt8">{dispute.description}</p>
        {dispute.responseText ? (
          <div className="req-msg tiny mt12">
            <b>Response:</b> {dispute.responseText}
          </div>
        ) : null}
        {canRespond ? (
          <div className="mt16">
            <label className="small-label">Your response</label>
            <textarea
              className="input mt8"
              maxLength={3000}
              value={response}
              onChange={(event) => setResponse(event.target.value)}
            />
            <div className="mt12">
              <EvidencePicker images={evidence} onChange={setEvidence} label="Optional response evidence" max={10} />
            </div>
            <button type="button" className="btn btn-primary mt12" disabled={busy} onClick={() => void act("respond")}>
              {busy ? "Saving…" : "Submit response"}
            </button>
          </div>
        ) : null}
        {canWithdraw ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm mt12"
            disabled={busy}
            onClick={() => void act("withdraw")}
          >
            Withdraw dispute
          </button>
        ) : null}
        <p className="tiny mt12">Resolution is manual. BorrowHere does not use AI to decide who is right.</p>
      </section>
    );
  }

  if (!eligible) return null;
  return (
    <details className="panel">
      <summary className="strong">Open a transaction dispute</summary>
      <p className="tiny mt8">
        Use this only when the issue needs manual review. For ordinary concerns, use Report transaction.
      </p>
      <label className="small-label mt16">Issue type</label>
      <select className="input mt8" value={type} onChange={(event) => setType(event.target.value)}>
        {TYPES.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <label className="small-label mt16">What happened?</label>
      <textarea
        className="input mt8"
        maxLength={3000}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
      />
      <label className="small-label mt16">
        Requested amount <span className="hint">optional</span>
      </label>
      <input
        className="input mt8"
        type="number"
        min="0"
        max="1000000"
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
      />
      <div className="mt16">
        <EvidencePicker images={evidence} onChange={setEvidence} label="Optional evidence" max={10} />
      </div>
      <button type="button" className="btn btn-primary mt16" disabled={busy} onClick={() => void open()}>
        {busy ? "Opening…" : "Open dispute"}
      </button>
    </details>
  );
}
