"use client";

import { useMemo, useState } from "react";
import { EvidencePicker } from "@/components/requests/EvidencePicker";
import { Sheet } from "@/components/ui/Sheet";
import { apiRequest } from "@/lib/api/client";
import { uploadedImageRefs } from "@/lib/images/refs";
import { toast } from "@/lib/toast";
import type { ListingImage } from "@/lib/types";

type Kind = "user" | "listing" | "transaction" | "no_show";

const OPTIONS: Record<Kind, Array<[string, string]>> = {
  user: [
    ["suspicious_behaviour", "Suspicious behaviour"],
    ["abusive_behaviour", "Abusive behaviour"],
    ["scam_fraud", "Scam or fraud concern"],
    ["inappropriate_communication", "Inappropriate communication"],
    ["unsafe_behaviour", "Unsafe behaviour"],
    ["other", "Other"],
  ],
  listing: [
    ["fake_listing", "Fake listing"],
    ["prohibited_item", "Prohibited item"],
    ["misleading_information", "Misleading information"],
    ["suspicious_listing", "Suspicious listing"],
    ["duplicate_spam", "Duplicate or spam"],
    ["other", "Other"],
  ],
  transaction: [
    ["item_not_received", "Item not received"],
    ["item_not_returned", "Item not returned"],
    ["deposit_issue", "Deposit issue"],
    ["damage_disagreement", "Damage disagreement"],
    ["missing_accessory", "Missing accessory"],
    ["unsafe_behaviour", "Unsafe behaviour"],
    ["other", "Other"],
  ],
  no_show: [["no_show", "Other person did not show up"]],
};

export function ReportSheet({
  kind,
  userId,
  listingId,
  requestId,
  label = "Report",
}: {
  kind: Kind;
  userId?: string;
  listingId?: string;
  requestId?: string;
  label?: string;
}) {
  const options = useMemo(() => OPTIONS[kind], [kind]);
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState(options[0][0]);
  const [description, setDescription] = useState("");
  const [evidence, setEvidence] = useState<ListingImage[]>([]);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (description.trim().length < 5) return toast("Add a short factual description.");
    setBusy(true);
    try {
      await apiRequest("/api/reports", {
        method: "POST",
        body: JSON.stringify({
          kind,
          userId,
          listingId,
          requestId,
          category,
          description,
          evidence: uploadedImageRefs(evidence),
        }),
      });
      setOpen(false);
      setDescription("");
      setEvidence([]);
      toast("Report submitted for manual review");
    } catch (error) {
      toast(error instanceof Error ? error.message : "The report could not be submitted.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>
        {label}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={kind === "no_show" ? "Report a no-show" : label}>
        <label className="small-label" htmlFor={`report-category-${kind}`}>
          Reason
        </label>
        <select
          id={`report-category-${kind}`}
          className="input mt8"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          {options.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
        <label className="small-label mt16" htmlFor={`report-description-${kind}`}>
          What happened?
        </label>
        <textarea
          id={`report-description-${kind}`}
          className="input mt8"
          maxLength={2000}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Share facts that will help a manual review. Reports do not automatically punish anyone."
        />
        <div className="mt16">
          <EvidencePicker images={evidence} onChange={setEvidence} label="Optional evidence" />
        </div>
        <button type="button" className="btn btn-primary mt16" disabled={busy} onClick={() => void submit()}>
          {busy ? "Submitting…" : "Submit report"}
        </button>
      </Sheet>
    </>
  );
}
