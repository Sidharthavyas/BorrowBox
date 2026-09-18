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
import { EmptyState } from "@/components/ui/EmptyState";
import { apiRequest } from "@/lib/api/client";
import { categoryIdFromLabel, categoryLabel } from "@/lib/data/categories";
import {
  DEFAULT_CATALOG,
  loadMarketplaceCatalog,
  type MarketplaceCatalog,
} from "@/lib/catalog";
import {
  AVAILABILITY_OPTIONS,
  CONDITIONS,
} from "@/lib/data/listings";
import { areasForCity } from "@/lib/data/places";
import { imageUploader } from "@/lib/images/uploader";
import { listingPath } from "@/lib/listing-slug";
import {
  clearDraft,
  publishListing,
  saveDraft,
  updateListing,
} from "@/lib/store/actions";
import { mergeState, useAppState } from "@/lib/store/store";
import { getListing, viewerKey } from "@/lib/store/selectors";
import { toast } from "@/lib/toast";
import type {
  Account,
  Listing,
  ListingDraft,
} from "@/lib/types";
import {
  LIMITS,
  hasErrors,
  validateWholeRupees,
  type Errors,
} from "@/lib/validation";

type ListField =
  | "name"
  | "description"
  | "pricePerDay"
  | "deposit"
  | "city"
  | "area";

const CONDITION_OPTIONS = CONDITIONS.map((c) => ({
  value: c,
  label: c,
}));

const AVAIL_OPTIONS = AVAILABILITY_OPTIONS.map((o) => ({
  value: o.key,
  label: o.label,
}));

function emptyDraft(account: Account): ListingDraft {
  return {
    name: "",
    category: "elec",
    description: "",
    pricePerDay: "",
    deposit: "",
    condition: "Like New",
    availability: "now",
    city: account.city || "Mumbai",
    area: account.area || "Andheri West",
    art: "tripod",
    images: [],
  };
}

function draftFromListing(listing: Listing): ListingDraft {
  return {
    name: listing.name,
    category: listing.category,
    description: listing.description,
    pricePerDay: String(listing.pricePerDay),
    deposit: listing.deposit ? String(listing.deposit) : "",
    condition: listing.condition,
    availability: listing.availability,
    city: listing.city,
    area: listing.area,
    art: listing.art,
    images: listing.images,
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
      requiredMessage:
        "Add a price per day. Put 0 if you want to lend it for free.",
    }),

    deposit: validateWholeRupees(d.deposit, {
      required: false,
      max: LIMITS.depositMax,
      requiredMessage: "",
    }),

    city:
      d.city.trim().length >= 2
        ? undefined
        : "Add a city.",

    area:
      d.area.trim().length >= 2
        ? undefined
        : "Add a pickup locality.",
  };
}

export function ListItemScreen({
  editId,
}: {
  editId?: string;
} = {}) {
  const title = editId ? "Edit listing" : "Share something";

  return (
    <RequireAuth
      header={<PlainBar title={title} />}
      title={
        editId
          ? "Log in to edit this listing"
          : "Log in to share something"
      }
      body="Borrowers see your first name, rating and area before they request, so every listing needs a member profile."
    >
      {(account) =>
        editId ? (
          <EditListingGate
            account={account}
            editId={editId}
          />
        ) : (
          <ListItemForm account={account} />
        )
      }
    </RequireAuth>
  );
}

function EditListingGate({
  account,
  editId,
}: {
  account: Account;
  editId: string;
}) {
  const state = useAppState();
  const listing = getListing(state, editId);

  const [loading, setLoading] = useState(!listing);

  useEffect(() => {
    if (listing) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();

    setLoading(true);

    void apiRequest<{ listing: Listing }>(
      `/api/listings/${encodeURIComponent(editId)}`,
      {
        cache: "no-store",
        signal: controller.signal,
      },
    )
      .then((data) => {
        mergeState((current) => ({
          ...current,
          listings: [
            data.listing,
            ...current.listings.filter(
              (item) => item.id !== data.listing.id,
            ),
          ],
        }));
      })
      .catch(() => undefined)
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [editId, listing]);

  if (!listing) {
    return loading ? (
      <div className="screen narrow">
        <PlainBar title="Edit listing" />

        <p className="tiny pad">
          Loading listing…
        </p>
      </div>
    ) : (
      <div className="screen narrow">
        <PlainBar title="Edit listing" />

        <EmptyState
          title="Listing not found"
          body="This listing may have been removed."
          action={{
            label: "Back to my listings",
            href: "/profile/listings",
          }}
        />
      </div>
    );
  }

  if (listing.ownerId !== account.id) {
    return (
      <div className="screen narrow">
        <PlainBar title="Edit listing" />

        <EmptyState
          title="You can’t edit this listing"
          body="Only the owner can make changes."
          action={{
            label: "Back",
            href: listingPath(listing),
          }}
        />
      </div>
    );
  }

  return (
    <ListItemForm
      account={account}
      initialListing={listing}
    />
  );
}

function ListItemForm({
  account,
  initialListing,
}: {
  account: Account;
  initialListing?: Listing;
}) {
  const router = useRouter();
  const state = useAppState();

  const stored = initialListing
    ? undefined
    : state.drafts[viewerKey(state)];

  const [draft, setDraft] = useState<ListingDraft>(() =>
    initialListing
      ? draftFromListing(initialListing)
      : stored ?? emptyDraft(account),
  );

  const [restored] = useState(Boolean(stored));

  const [artChosen, setArtChosen] = useState(
    Boolean(initialListing || stored),
  );

  const [submitted, setSubmitted] = useState(false);

  const [publishing, setPublishing] = useState(false);

  const [catalog, setCatalog] =
    useState<MarketplaceCatalog>(DEFAULT_CATALOG);

  const [addingCategory, setAddingCategory] = useState(
    !DEFAULT_CATALOG.categories.some(
      (category) => category.id === draft.category,
    ),
  );

  const [customCategoryLabel, setCustomCategoryLabel] =
    useState(
      DEFAULT_CATALOG.categories.some(
        (category) => category.id === draft.category,
      )
        ? ""
        : categoryLabel(draft.category),
    );

  const [customCity, setCustomCity] = useState("");

  const [customArea, setCustomArea] = useState("");

  const [addingCity, setAddingCity] = useState(false);

  const [addingArea, setAddingArea] = useState(false);

  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const controller = new AbortController();

    void loadMarketplaceCatalog(controller.signal)
      .then(setCatalog)
      .catch(() => undefined);

    return () => controller.abort();
  }, []);

  const editing = Boolean(initialListing);

  const initialPublicIds = new Set(
    initialListing?.images.flatMap((image) =>
      image.publicId ? [image.publicId] : [],
    ) ?? [],
  );

  // Autosave only new-listing drafts.
  // Existing listings are persisted only after Save changes.
  const dirty = editing
    ? JSON.stringify(draft) !==
      JSON.stringify(draftFromListing(initialListing!))
    : Boolean(
        draft.name ||
          draft.description ||
          draft.pricePerDay ||
          draft.deposit ||
          draft.images.length,
      );

  useEffect(() => {
    if (editing || publishing || !dirty) {
      return;
    }

    const t = setTimeout(() => {
      saveDraft(draft);
    }, 500);

    return () => clearTimeout(t);
  }, [draft, dirty, editing, publishing]);

  const errors: Errors<ListField> =
    submitted
      ? validate(draft)
      : {};

  const update = <
    K extends keyof ListingDraft,
  >(
    key: K,
    value: ListingDraft[K],
  ) => {
    setDraft((d) => ({
      ...d,
      [key]: value,
    }));
  };

  const discard = async () => {
    const uploads = draft.images.filter(
      (image) =>
        image.publicId &&
        !initialPublicIds.has(image.publicId),
    );

    if (initialListing) {
      setDraft(
        draftFromListing(initialListing),
      );

      setArtChosen(true);

      setAddingCategory(
        !DEFAULT_CATALOG.categories.some(
          (category) =>
            category.id ===
            initialListing.category,
        ),
      );

      setCustomCategoryLabel(
        categoryLabel(initialListing.category),
      );

      setAddingCity(false);
      setAddingArea(false);
    } else {
      clearDraft();

      setDraft(emptyDraft(account));

      setArtChosen(false);
    }

    setSubmitted(false);

    await Promise.allSettled(
      uploads.map((image) =>
        imageUploader.remove(image),
      ),
    );

    toast(
      initialListing
        ? "Changes discarded"
        : "Draft discarded",
    );
  };

  const onSubmit = async (
    event: FormEvent,
  ) => {
    event.preventDefault();

    setSubmitted(true);

    const found = validate(draft);

    if (hasErrors(found)) {
      toast(
        "Fill in the highlighted fields",
      );

      requestAnimationFrame(() =>
        formRef.current
          ?.querySelector<HTMLElement>(
            "[aria-invalid='true']",
          )
          ?.focus(),
      );

      return;
    }

    if (
      addingCategory &&
      customCategoryLabel.trim().length < 2
    ) {
      toast("Add a category name");

      return;
    }

    setPublishing(true);

    const input = {
      name: draft.name,
      category: draft.category,
      description: draft.description,
      pricePerDay: Number(
        draft.pricePerDay,
      ),
      deposit: Number(
        draft.deposit || 0,
      ),
      condition: draft.condition,
      availability: draft.availability,
      city: draft.city.trim(),
      area: draft.area.trim(),
      art: draft.art,
      images: draft.images,
    };

    const result = initialListing
      ? await updateListing(
          initialListing.id,
          input,
        )
      : await publishListing(input);

    if (!result.ok) {
      setPublishing(false);

      toast(result.error);

      return;
    }

    if (initialListing) {
      toast("Listing updated");

      router.replace(
        listingPath(result.value),
      );
    } else {
      router.replace(
        `/list/published/${result.value.id}`,
      );
    }
  };

  return (
    <div className="screen narrow fade">
      <PlainBar
        title={
          initialListing
            ? "Edit listing"
            : "Share something"
        }
        right={
          restored || dirty ? (
            <button
              type="button"
              className="text-btn"
              onClick={() =>
                void discard()
              }
            >
              {initialListing
                ? "Discard changes"
                : "Discard"}
            </button>
          ) : undefined
        }
      />

      <form
        ref={formRef}
        onSubmit={(event) =>
          void onSubmit(event)
        }
        noValidate
      >
        <div className="pad">
          <p className="sub">
            {initialListing
              ? "Update the details borrowers see for this item."
              : "Lend something you already own to someone nearby. It takes about a minute."}
          </p>

          {restored ? (
            <p className="field-note">
              <Icon
                name="clock"
                size={12}
              />{" "}
              We restored your unfinished
              listing.
            </p>
          ) : null}

          <PhotoPicker
            images={draft.images}
            art={draft.art}
            artChosen={artChosen}
            onImagesChange={(images) =>
              update(
                "images",
                images,
              )
            }
            onArtChange={(art) => {
              setArtChosen(true);

              update("art", art);
            }}
            preservePublicIds={
              initialPublicIds
            }
          />

          <Field
            id="f-name"
            label="What are you sharing?"
            error={errors.name}
          >
            <input
              className="input"
              placeholder="e.g. JBL Speaker"
              maxLength={
                LIMITS.nameMax + 10
              }
              value={draft.name}
              onChange={(e) =>
                update(
                  "name",
                  e.target.value,
                )
              }
              {...fieldA11y(
                "f-name",
                errors.name,
              )}
            />
          </Field>

          <Field
            id="f-cat"
            label="Category"
            hint="choose one or add your own"
          >
            <select
              id="f-cat"
              className="input"
              value={
                addingCategory
                  ? "__custom__"
                  : draft.category
              }
              onChange={(e) => {
                if (
                  e.target.value ===
                  "__custom__"
                ) {
                  setAddingCategory(true);

                  setCustomCategoryLabel(
                    "",
                  );

                  return;
                }

                setAddingCategory(false);

                setCustomCategoryLabel(
                  "",
                );

                update(
                  "category",
                  e.target.value,
                );
              }}
            >
              {catalog.categories.map(
                (c) => (
                  <option
                    key={c.id}
                    value={c.id}
                  >
                    {c.label}
                  </option>
                ),
              )}

              <option value="__custom__">
                + Add a new category
              </option>
            </select>

            {addingCategory ? (
              <input
                className="input mt8"
                value={
                  customCategoryLabel
                }
                maxLength={48}
                placeholder="e.g. Photography gear"
                aria-label="New category name"
                onChange={(e) => {
                  setCustomCategoryLabel(
                    e.target.value,
                  );

                  update(
                    "category",
                    categoryIdFromLabel(
                      e.target.value,
                    ),
                  );
                }}
              />
            ) : null}
          </Field>

          <Field
            id="f-about"
            label="Description"
            error={
              errors.description
            }
            note={
              <p className="counter">
                {
                  draft.description
                    .length
                }
                /
                {
                  LIMITS.descriptionMax
                }
              </p>
            }
          >
            <textarea
              className="input"
              placeholder="Condition, what's included, anything a borrower should know."
              value={
                draft.description
              }
              onChange={(e) =>
                update(
                  "description",
                  e.target.value,
                )
              }
              {...fieldA11y(
                "f-about",
                errors.description,
              )}
            />
          </Field>

          <div className="two mt16">
            <div>
              <label
                className="small-label"
                htmlFor="f-price"
              >
                Price per day
              </label>

              <div className="prefix">
                <span className="rs">
                  ₹
                </span>

                <input
                  className="input"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="100"
                  value={
                    draft.pricePerDay
                  }
                  onChange={(e) =>
                    update(
                      "pricePerDay",
                      e.target.value.replace(
                        /[^\d]/g,
                        "",
                      ),
                    )
                  }
                  {...fieldA11y(
                    "f-price",
                    errors.pricePerDay,
                  )}
                />
              </div>
            </div>

            <div>
              <label
                className="small-label"
                htmlFor="f-dep"
              >
                Refundable deposit
              </label>

              <div className="prefix">
                <span className="rs">
                  ₹
                </span>

                <input
                  className="input"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="1000"
                  value={draft.deposit}
                  onChange={(e) =>
                    update(
                      "deposit",
                      e.target.value.replace(
                        /[^\d]/g,
                        "",
                      ),
                    )
                  }
                  {...fieldA11y(
                    "f-dep",
                    errors.deposit,
                  )}
                />
              </div>
            </div>
          </div>

          {errors.pricePerDay ? (
            <p
              className="errmsg"
              id="f-price-error"
            >
              {errors.pricePerDay}
            </p>
          ) : null}

          {errors.deposit ? (
            <p
              className="errmsg"
              id="f-dep-error"
            >
              {errors.deposit}
            </p>
          ) : null}

          <p className="tiny mt8">
            The deposit is returned to
            the borrower once you get
            your item back in good
            condition.
          </p>

          <div className="field">
            <span
              className="field-label"
              id="cond-label"
            >
              Condition
            </span>

            <div aria-labelledby="cond-label">
              <ChipGroup
                label="Condition"
                hideLabel
                tone="lime"
                options={
                  CONDITION_OPTIONS
                }
                value={
                  draft.condition
                }
                onChange={(v) =>
                  update(
                    "condition",
                    v,
                  )
                }
              />
            </div>
          </div>

          <div className="field">
            <span className="field-label">
              Availability
            </span>

            <ChipGroup
              label="Availability"
              hideLabel
              tone="lime"
              options={
                AVAIL_OPTIONS
              }
              value={
                draft.availability
              }
              onChange={(v) =>
                update(
                  "availability",
                  v,
                )
              }
            />
          </div>

          <Field
            id="f-city"
            label="City"
            error={errors.city}
          >
            <select
              className="input"
              value={
                addingCity
                  ? "__custom__"
                  : draft.city
              }
              onChange={(e) => {
                if (
                  e.target.value ===
                  "__custom__"
                ) {
                  setAddingCity(true);

                  setCustomCity("");

                  setAddingArea(true);

                  setCustomArea("");

                  update("city", "");

                  update("area", "");

                  return;
                }

                const city =
                  e.target.value;

                const areas =
                  areasForCity(
                    city,
                    catalog.places,
                  );

                setAddingCity(false);

                setAddingArea(false);

                update("city", city);

                update(
                  "area",
                  areas[0] ?? "",
                );
              }}
              {...fieldA11y(
                "f-city",
                errors.city,
              )}
            >
              {[
                ...new Set([
                  ...catalog.places.map(
                    (place) =>
                      place.city,
                  ),
                  ...(!addingCity &&
                  draft.city
                    ? [draft.city]
                    : []),
                ]),
              ].map((city) => (
                <option
                  key={city}
                  value={city}
                >
                  {city}
                </option>
              ))}

              <option value="__custom__">
                + Add another city
              </option>
            </select>

            {addingCity ? (
              <input
                className="input mt8"
                value={customCity}
                maxLength={80}
                placeholder="Enter city"
                aria-label="New city"
                onChange={(e) => {
                  setCustomCity(
                    e.target.value,
                  );

                  update(
                    "city",
                    e.target.value,
                  );
                }}
              />
            ) : null}
          </Field>

          <Field
            id="f-area"
            label="Pickup area"
            hint="shown to borrowers instead of your address"
            error={errors.area}
            note={
              <p className="field-note">
                <Icon
                  name="eye"
                  size={12}
                />{" "}
                People only see the
                area and rough
                distance, never your
                flat or building.
              </p>
            }
          >
            <select
              className="input"
              value={
                addingArea
                  ? "__custom__"
                  : draft.area
              }
              onChange={(e) => {
                if (
                  e.target.value ===
                  "__custom__"
                ) {
                  setAddingArea(true);

                  setCustomArea("");

                  update("area", "");

                  return;
                }

                setAddingArea(false);

                update(
                  "area",
                  e.target.value,
                );
              }}
              {...fieldA11y(
                "f-area",
                errors.area,
              )}
            >
              {[
                ...new Set([
                  ...areasForCity(
                    draft.city,
                    catalog.places,
                  ),
                  ...(!addingArea &&
                  draft.area
                    ? [draft.area]
                    : []),
                ]),
              ].map((area) => (
                <option
                  key={area}
                  value={area}
                >
                  {area}
                </option>
              ))}

              <option value="__custom__">
                + Add another locality
              </option>
            </select>

            {addingArea ? (
              <input
                className="input mt8"
                value={customArea}
                maxLength={80}
                placeholder="Enter locality / area"
                aria-label="New locality"
                onChange={(e) => {
                  setCustomArea(
                    e.target.value,
                  );

                  update(
                    "area",
                    e.target.value,
                  );
                }}
              />
            ) : null}
          </Field>

          <div className="mt20">
            <SafetyCard />
          </div>
        </div>

        <div className="actionbar with-nav">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={publishing}
          >
            {publishing
              ? initialListing
                ? "Saving…"
                : "Publishing…"
              : initialListing
                ? "Save changes"
                : "Publish listing"}
          </button>
        </div>
      </form>
    </div>
  );
}