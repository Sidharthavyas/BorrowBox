import { authClient } from "@/lib/auth-client";
import { apiRequest, ApiClientError } from "@/lib/api/client";
import { categoryLabel } from "@/lib/data/categories";
import { AVAILABILITY_OPTIONS } from "@/lib/data/listings";
import type { Account, BorrowRequest, Listing, ListingDraft, NotificationPrefs, Review } from "@/lib/types";
import { normalisePhone } from "@/lib/validation";
import { getState, mergeState, refreshServerState, resetState, setState } from "./store";
import { currentAccount, DEFAULT_NOTIFICATION_PREFS, threadKey, viewerKey } from "./selectors";

type Result<T = void> = { ok: true; value: T } | { ok: false; error: string; field?: string; code?: string };

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = (error: string, field?: string, code?: string): Result<never> => ({ ok: false, error, field, code });

function fromError(error: unknown, field?: string): Result<never> {
  if (error instanceof ApiClientError) return fail(error.message, field, error.code);
  if (error instanceof Error) return fail(error.message, field);
  return fail("Something went wrong. Please try again.", field);
}

export function completeOnboarding() {
  setState((state) => (state.onboarded ? state : { ...state, onboarded: true }));
}

export interface RegisterInput {
  name: string;
  email: string;
  phone: string;
  city: string;
  area: string;
  password: string;
}

export async function registerAccount(input: RegisterInput): Promise<Result<Account>> {
  const authResult = await authClient.signUp.email({
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    password: input.password,
    callbackURL: "/",
  });
  if (authResult.error) {
    return fail("Could not create this account. Check your details, or log in if you already registered.", "email", authResult.error.code);
  }
  try {
    await apiRequest<{ account: Account }>("/api/profile", {
      method: "PATCH",
      body: JSON.stringify({ phone: normalisePhone(input.phone), city: input.city, area: input.area }),
    });
    await refreshServerState(true);
    const account = currentAccount(getState());
    if (!account) return fail("Your account was created, but the profile could not be loaded. Please log in.");
    return ok(account);
  } catch (error) {
    return fromError(error);
  }
}

export async function logIn(email: string, password: string): Promise<Result<Account>> {
  const authResult = await authClient.signIn.email({
    email: email.trim().toLowerCase(),
    password,
    rememberMe: true,
  });
  if (authResult.error) return fail("Email or password is incorrect.", "email", authResult.error.code);
  try {
    await refreshServerState(true);
    const account = currentAccount(getState());
    return account ? ok(account) : fail("Signed in, but your profile could not be loaded.");
  } catch (error) {
    return fromError(error);
  }
}

export async function logInWithGoogle(callbackURL: string): Promise<Result> {
  const result = await authClient.signIn.social({ provider: "google", callbackURL });
  if (result.error) return fail(result.error.message || "Google sign-in could not start.");
  return ok(undefined);
}

export async function logOut(): Promise<void> {
  await authClient.signOut();
  await refreshServerState(true);
}

export async function updateProfile(changes: Pick<Account, "name" | "city" | "area" | "bio">): Promise<Result<Account>> {
  if (!getState().session) return fail("Log in to edit your profile.");
  try {
    const data = await apiRequest<{ account: Account }>("/api/profile", {
      method: "PATCH",
      body: JSON.stringify(changes),
    });
    mergeState((state) => ({ ...state, accounts: { ...state.accounts, [data.account.id]: data.account }, location: data.account.area || state.location }));
    return ok(data.account);
  } catch (error) {
    return fromError(error);
  }
}

export function resetDeviceData() {
  resetState();
  void refreshServerState(true);
}

export async function toggleFavorite(listingId: string): Promise<Result<boolean>> {
  const state = getState();
  const me = state.session?.accountId;
  if (!me) return fail("Log in to save items.", undefined, "unauthenticated");
  const list = state.favorites[me] ?? [];
  const saved = !list.includes(listingId);
  mergeState((current) => ({
    ...current,
    favorites: {
      ...current.favorites,
      [me]: saved ? [listingId, ...list] : list.filter((id) => id !== listingId),
    },
  }));
  try {
    await apiRequest(saved ? `/api/listings/${listingId}/favorite` : `/api/listings/${listingId}/favorite`, {
      method: saved ? "POST" : "DELETE",
    });
    return ok(saved);
  } catch (error) {
    mergeState((current) => ({ ...current, favorites: { ...current.favorites, [me]: list } }));
    return fromError(error);
  }
}

export function recordView(listingId: string) {
  const state = getState();
  const key = viewerKey(state);
  const list = state.recentlyViewed[key] ?? [];
  mergeState((current) => ({
    ...current,
    recentlyViewed: {
      ...current.recentlyViewed,
      [key]: [listingId, ...list.filter((id) => id !== listingId)].slice(0, 8),
    },
  }));
  if (state.session) void apiRequest(`/api/listings/${listingId}/view`, { method: "POST" }).catch(() => undefined);
}

export function setLocation(location: string) {
  setState((state) => ({ ...state, location }));
}

export function saveDraft(draft: ListingDraft) {
  setState((state) => ({ ...state, drafts: { ...state.drafts, [viewerKey(state)]: draft } }));
}

export function clearDraft() {
  setState((state) => {
    const drafts = { ...state.drafts };
    delete drafts[viewerKey(state)];
    return { ...state, drafts };
  });
}

export interface PublishInput {
  name: string;
  category: Listing["category"];
  description: string;
  pricePerDay: number;
  deposit: number;
  condition: Listing["condition"];
  availability: Listing["availability"];
  city: string;
  area: string;
  art: Listing["art"];
  images: Listing["images"];
}

export async function publishListing(input: PublishInput): Promise<Result<Listing>> {
  const ownerId = getState().session?.accountId;
  if (!ownerId) return fail("Log in to share something.");
  try {
    const data = await apiRequest<{ listing: Listing }>("/api/listings", {
      method: "POST",
      body: JSON.stringify({
        ...input,
        name: input.name.trim(),
        description: input.description.trim() || "No description added yet.",
        availabilityLabel: AVAILABILITY_OPTIONS.find((option) => option.key === input.availability)?.label ?? "Available",
        tags: [categoryLabel(input.category)],
        images: input.images.map((image) => ({
          publicId: image.publicId,
          width: image.width,
          height: image.height,
        })),
      }),
    });
    mergeState((state) => {
      const drafts = { ...state.drafts };
      delete drafts[ownerId];
      return { ...state, listings: [data.listing, ...state.listings.filter((listing) => listing.id !== data.listing.id)], drafts };
    });
    return ok(data.listing);
  } catch (error) {
    return fromError(error);
  }
}

export async function updateListing(listingId: string, input: PublishInput): Promise<Result<Listing>> {
  const ownerId = getState().session?.accountId;
  if (!ownerId) return fail("Log in to edit your listing.");
  try {
    const data = await apiRequest<{ listing: Listing }>(`/api/listings/${listingId}`, {
      method: "PATCH",
      body: JSON.stringify({
        ...input,
        name: input.name.trim(),
        description: input.description.trim() || "No description added yet.",
        availabilityLabel: AVAILABILITY_OPTIONS.find((option) => option.key === input.availability)?.label ?? "Available",
        tags: [categoryLabel(input.category)],
        images: input.images.map((image) => ({
          publicId: image.publicId,
          width: image.width,
          height: image.height,
        })),
      }),
    });
    mergeState((state) => ({
      ...state,
      listings: state.listings.map((listing) => (listing.id === data.listing.id ? data.listing : listing)),
    }));
    return ok(data.listing);
  } catch (error) {
    return fromError(error);
  }
}

export async function removeListing(listingId: string): Promise<Result> {
  const state = getState();
  const listing = state.listings.find((item) => item.id === listingId);
  if (!listing || listing.ownerId !== state.session?.accountId) return fail("You can only remove your own listings.");
  try {
    await apiRequest(`/api/listings/${listingId}`, { method: "DELETE" });
    mergeState((current) => ({ ...current, listings: current.listings.filter((item) => item.id !== listingId) }));
    return ok(undefined);
  } catch (error) {
    return fromError(error);
  }
}

export interface RequestInput {
  listingId: string;
  startDate: string;
  endDate: string;
  message: string;
}

export async function createRequest(input: RequestInput): Promise<Result<BorrowRequest>> {
  if (!getState().session) return fail("Log in to send a request.");
  try {
    const data = await apiRequest<{ request: BorrowRequest }>("/api/requests", {
      method: "POST",
      body: JSON.stringify(input),
    });
    mergeState((state) => ({ ...state, requests: [data.request, ...state.requests.filter((request) => request.id !== data.request.id)] }));
    return ok(data.request);
  } catch (error) {
    return fromError(error);
  }
}

type RequestAction = "accept" | "decline" | "cancel" | "ready" | "borrowed" | "return" | "complete";

async function transitionRequest(id: string, action: RequestAction): Promise<Result<BorrowRequest>> {
  try {
    const data = await apiRequest<{ request: BorrowRequest }>(`/api/requests/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ action }),
    });
    mergeState((state) => ({
      ...state,
      requests: state.requests.map((request) => (request.id === id ? data.request : request)),
    }));
    return ok(data.request);
  } catch (error) {
    return fromError(error);
  }
}

export const acceptRequest = (id: string) => transitionRequest(id, "accept");
export const declineRequest = (id: string) => transitionRequest(id, "decline");
export const cancelRequest = (id: string) => transitionRequest(id, "cancel");
export const markReadyForPickup = (id: string) => transitionRequest(id, "ready");
export const markBorrowed = (id: string) => transitionRequest(id, "borrowed");
export const requestReturn = (id: string) => transitionRequest(id, "return");
export const completeReturn = (id: string) => transitionRequest(id, "complete");
export async function sendMessage(otherId: string, text: string): Promise<Result> {
  const me = getState().session?.accountId;
  const body = text.trim();
  if (!me) return fail("Log in to send messages.");
  if (!body) return fail("Write a message first.");
  try {
    const data = await apiRequest<{ message: { id: string; senderId: string; text: string; sentAt: number } }>(
      `/api/messages/${otherId}`,
      { method: "POST", body: JSON.stringify({ text: body }) },
    );
    const key = threadKey(me, otherId);
    mergeState((state) => ({
      ...state,
      threads: { ...state.threads, [key]: [...(state.threads[key] ?? []), data.message] },
    }));
    return ok(undefined);
  } catch (error) {
    return fromError(error);
  }
}

export function markNotificationsSeen() {
  const me = getState().session?.accountId;
  if (!me) return;
  const now = Date.now();
  mergeState((state) => ({ ...state, notificationsSeenAt: { ...state.notificationsSeenAt, [me]: now } }));
  void apiRequest("/api/profile", { method: "PATCH", body: JSON.stringify({ markNotificationsSeen: true }) }).catch(() => undefined);
}

export function setNotificationPref(key: keyof NotificationPrefs, value: boolean) {
  const me = getState().session?.accountId;
  if (!me) return;
  const prefs = { ...(getState().notificationPrefs[me] ?? DEFAULT_NOTIFICATION_PREFS), [key]: value };
  mergeState((state) => ({ ...state, notificationPrefs: { ...state.notificationPrefs, [me]: prefs } }));
  void apiRequest("/api/profile", { method: "PATCH", body: JSON.stringify({ notificationPrefs: prefs }) }).catch(() => undefined);
}

export async function submitReview(requestId: string, rating: number, comment: string): Promise<Result<Review>> {
  if (!getState().session) return fail("Log in to leave a review.");
  try {
    const data = await apiRequest<{ review: Review }>("/api/reviews", {
      method: "POST",
      body: JSON.stringify({ requestId, rating, comment }),
    });
    return ok(data.review);
  } catch (error) {
    return fromError(error);
  }
}
