"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { ChipGroup } from "@/components/forms/ChipGroup";
import { Field, fieldA11y } from "@/components/forms/Field";
import { PhotoPicker } from "@/components/forms/PhotoPicker";
import { PlainBar } from "@/components/layout/TopBars";
import { SafetyCard } from "@/components/listings/SafetyCard";
import { Icon } from "@/components/ui/Icon";
import { LISTABLE_CATEGORIES } from "@/lib/data/categories";
import { AVAILABILITY_OPTIONS, CONDITIONS } from "@/lib/data/listings";
import { AREAS } from "@/lib/data/places";
import { imageUploader } from "@/lib/images/uploader";
import { clearDraft, publishListing, saveDraft } from "@/lib/store/actions";
import { useAppState } from "@/lib/store/store";
import { viewerKey } from "@/lib/store/selectors";
import { toast } from "@/lib/toast";
import type { Account, ListingDraft } from "@/lib/types";
import { LIMITS, hasErrors, validateWholeRupees, type Errors } from "@/lib/validation";

type ListField = "name" | "description" | "pricePerDay" | "deposit";

const CONDITION_OPTIONS = CONDITIONS.map((c) => ({ value: c, label: c }));
const AVAIL_OPTIONS = AVAILABILITY_OPTIONS.map((o) => ({ value: o.key, label: o.label }));

function emptyDraft(account: Account): ListingDraft {
  return {
    name: "",
    category: "elec",
    description: "",
    pricePerDay: "",
    deposit: "",
    condition: "Like New",
    availability: "now",
    area: AREAS.includes(account.area) ? account.area : AREAS[0],
    art: "tripod",
    images: [],
  };
}

function validate(d: ListingDraft): Errors<ListField> {
  const name = d.name.trim();
  return {
    name: !name
      ? "Give your item a name people will recognise."
      : name.length < LIMITS.nameMin
        ? `Use at least ${LIMITS.nameMin} characters.`
        : name.length > LIMITS.nameMax
          ? `Keep the name under ${LIMITS.nameMax} characters.`
          : undefined,
    description:
      d.description.length > LIMITS.descriptionMax
        ? `Keep the description under ${LIMITS.descriptionMax} characters.`
        : undefined,
    pricePerDay: validateWholeRupees(d.pricePerDay, {
      required: true,
      max: LIMITS.priceMax,
      requiredMessage: "Add a price per day. Put 0 if you want to lend it for free.",
    }),
    deposit: validateWholeRupees(d.deposit, { required: false, max: LIMITS.depositMax, requiredMessage: "" }),
  };
}

export function ListItemScreen() {
  return (
    <RequireAuth
      header={<PlainBar title="Share something" />}
      title="Log in to share something"
      body="Borrowers see your first name, rating and area before they request, so every listing needs a member profile."
    >
      {(account) => <ListItemForm account={account} />}
    </RequireAuth>
  );
}

function ListItemForm({ account }: { account: Account }) {
  const router = useRouter();
  const state = useAppState();
  const stored = state.drafts[viewerKey(state)];
  const [draft, setDraft] = useState<ListingDraft>(() => stored ?? emptyDraft(account));
  const [restored] = useState(Boolean(stored));
  const [artChosen, setArtChosen] = useState(Boolean(stored));
  const [submitted, setSubmitted] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // Autosave a draft so leaving the screen doesn't lose work.
  const dirty = draft.name || draft.description || draft.pricePerDay || draft.deposit || draft.images.length;
  useEffect(() => {
    if (publishing || !dirty) return;
    const t = setTimeout(() => saveDraft(draft), 500);
    return () => clearTimeout(t);
  }, [draft, dirty, publishing]);

  const errors: Errors<ListField> = submitted ? validate(draft) : {};

  const update = <K extends keyof ListingDraft>(key: K, value: ListingDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
  };

  const discard = async () => {
    const uploads = draft.images.filter((image) => image.publicId);
    clearDraft();
    setDraft(emptyDraft(account));
    setArtChosen(false);
    setSubmitted(false);
    await Promise.allSettled(uploads.map((image) => imageUploader.remove(image)));
    toast("Draft discarded");
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    const found = validate(draft);
    if (hasErrors(found)) {
      toast("Fill in the highlighted fields");
      // Focus after React renders the error state.
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());
      return;
    }
    setPublishing(true);
    const result = await publishListing({
      name: draft.name,
      category: draft.category,
      description: draft.description,
      pricePerDay: Number(draft.pricePerDay),
      deposit: Number(draft.deposit || 0),
      condition: draft.condition,
      availability: draft.availability,
      area: draft.area,
      art: draft.art,
      images: draft.images,
    });
    if (!result.ok) {
      setPublishing(false);
      toast(result.error);
      return;
    }
    router.replace(`/list/published/${result.value.id}`);
  };

  return (
    <div className="screen narrow fade">
      <PlainBar
        title="Share something"
        right={
          restored || dirty ? (
            <button type="button" className="text-btn" onClick={() => void discard()}>
              Discard
            </button>
          ) : undefined
        }
      />
      <form ref={formRef} onSubmit={(event) => void onSubmit(event)} noValidate>
        <div className="pad">
          <p className="sub">Lend something you already own to someone nearby. It takes about a minute.</p>
          {restored ? (
            <p className="field-note">
              <Icon name="clock" size={12} /> We restored your unfinished listing.
            </p>
          ) : null}

          <PhotoPicker
            images={draft.images}
            art={draft.art}
            artChosen={artChosen}
            onImagesChange={(images) => update("images", images)}
            onArtChange={(art) => {
              setArtChosen(true);
              update("art", art);
            }}
          />

          <Field id="f-name" label="What are you sharing?" error={errors.name}>
            <input
              className="input"
              placeholder="e.g. JBL Speaker"
              maxLength={LIMITS.nameMax + 10}
              value={draft.name}
              onChange={(e) => update("name", e.target.value)}
              {...fieldA11y("f-name", errors.name)}
            />
          </Field>

          <Field id="f-cat" label="Category">
            <select
              id="f-cat"
              className="input"
              value={draft.category}
              onChange={(e) => update("category", e.target.value as ListingDraft["category"])}
            >
              {LISTABLE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>

          <Field
            id="f-about"
            label="Description"
            error={errors.description}
            note={
              <p className="counter">
                {draft.description.length}/{LIMITS.descriptionMax}
              </p>
            }
          >
            <textarea
              className="input"
              placeholder="Condition, what's included, anything a borrower should know."
              value={draft.description}
              onChange={(e) => update("description", e.target.value)}
              {...fieldA11y("f-about", errors.description)}
            />
          </Field>

          <div className="two mt16">
            <div>
              <label className="small-label" htmlFor="f-price">
                Price per day
              </label>
              <div className="prefix">
                <span className="rs">₹</span>
                <input
                  className="input"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="100"
                  value={draft.pricePerDay}
                  onChange={(e) => update("pricePerDay", e.target.value.replace(/[^\d]/g, ""))}
                  {...fieldA11y("f-price", errors.pricePerDay)}
                />
              </div>
            </div>
            <div>
              <label className="small-label" htmlFor="f-dep">
                Refundable deposit
              </label>
              <div className="prefix">
                <span className="rs">₹</span>
                <input
                  className="input"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="1000"
                  value={draft.deposit}
                  onChange={(e) => update("deposit", e.target.value.replace(/[^\d]/g, ""))}
                  {...fieldA11y("f-dep", errors.deposit)}
                />
              </div>
            </div>
          </div>
          {errors.pricePerDay ? (
            <p className="errmsg" id="f-price-error">
              {errors.pricePerDay}
            </p>
          ) : null}
          {errors.deposit ? (
            <p className="errmsg" id="f-dep-error">
              {errors.deposit}
            </p>
          ) : null}
          <p className="tiny mt8">
            The deposit is returned to the borrower once you get your item back in good condition.
          </p>

          <div className="field">
            <span className="field-label" id="cond-label">
              Condition
            </span>
            <div aria-labelledby="cond-label">
              <ChipGroup
                label="Condition"
                hideLabel
                tone="lime"
                options={CONDITION_OPTIONS}
                value={draft.condition}
                onChange={(v) => update("condition", v)}
              />
            </div>
          </div>

          <div className="field">
            <span className="field-label">Availability</span>
            <ChipGroup
              label="Availability"
              hideLabel
              tone="lime"
              options={AVAIL_OPTIONS}
              value={draft.availability}
              onChange={(v) => update("availability", v)}
            />
          </div>

          <Field
            id="f-area"
            label="Pickup area"
            hint="shown to borrowers instead of your address"
            note={
              <p className="field-note">
                <Icon name="eye" size={12} /> People only see the area and rough distance, never your flat or building.
              </p>
            }
          >
            <select id="f-area" className="input" value={draft.area} onChange={(e) => update("area", e.target.value)}>
              {AREAS.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </Field>

          <div className="mt20">
            <SafetyCard />
          </div>
        </div>
        <div className="actionbar with-nav">
          <button type="submit" className="btn btn-primary" disabled={publishing}>
            {publishing ? "Publishing…" : "Publish listing"}
          </button>
        </div>
      </form>
    </div>
  );
}
