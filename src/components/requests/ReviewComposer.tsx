"use client";

import { useEffect, useState, type FormEvent } from "react";
import { apiRequest } from "@/lib/api/client";
import { submitReview } from "@/lib/store/actions";
import { toast } from "@/lib/toast";

export function ReviewComposer({ requestId, otherName }: { requestId: string; otherName: string }) {
  const [eligible, setEligible] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<{ eligible: boolean; submitted: boolean }>(
      `/api/reviews/eligibility?requestId=${encodeURIComponent(requestId)}`,
      { cache: "no-store", signal: controller.signal },
    )
      .then((data) => {
        setEligible(data.eligible);
        setSubmitted(data.submitted);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [requestId]);

  if (loading) return null;
  if (submitted) {
    return (
      <div className="panel">
        <h2 style={{ fontSize: 15 }}>Review submitted</h2>
        <p className="tiny mt8">
          Your review of {otherName} is saved privately. It will publish when they review you, or automatically after
          seven days.
        </p>
      </div>
    );
  }
  if (!eligible) return null;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const text = comment.trim();
    if (text.length < 2) return toast("Add a short comment about the exchange.");
    setSaving(true);
    const result = await submitReview(requestId, rating, text);
    setSaving(false);
    if (!result.ok) return toast(result.error);
    setSubmitted(true);
    setEligible(false);
    toast("Review saved privately");
  };

  return (
    <form className="panel" onSubmit={(event) => void onSubmit(event)}>
      <h2 style={{ fontSize: 15 }}>Review {otherName}</h2>
      <p className="tiny mt8">
        Only completed exchanges can be reviewed. Your review stays private until the other person reviews, or for up to
        seven days.
      </p>
      <div className="btn-row mt12" role="radiogroup" aria-label="Rating out of 5">
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            type="button"
            className={`btn btn-sm ${rating === value ? "btn-primary" : "btn-ghost"}`}
            role="radio"
            aria-checked={rating === value}
            onClick={() => setRating(value)}
          >
            {value}★
          </button>
        ))}
      </div>
      <label className="small-label mt16" htmlFor={`review-${requestId}`}>
        Comment
      </label>
      <textarea
        id={`review-${requestId}`}
        className="input mt8"
        maxLength={1000}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        placeholder="How did the handover, communication and return go?"
      />
      <button className="btn btn-primary mt12" type="submit" disabled={saving}>
        {saving ? "Submitting…" : "Submit review"}
      </button>
    </form>
  );
}
