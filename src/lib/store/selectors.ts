import { distanceBetween } from "@/lib/data/places";
import type { Account, AppState, BorrowRequest, Listing, NotificationPrefs, PublicUser } from "@/lib/types";

export const GUEST = "guest";

export function threadKey(a: string, b: string): string {
  return [a, b].sort().join("__");
}

export function currentAccount(state: AppState): Account | null {
  const id = state.session?.accountId;
  return id ? (state.accounts[id] ?? null) : null;
}

export function viewerKey(state: AppState): string {
  return state.session?.accountId ?? GUEST;
}

/** Public projection only — never exposes email or phone. */
export function getUser(state: AppState, id: string): PublicUser | null {
  const account = state.accounts[id];
  if (!account) return null;
  const { email: _email, phone: _phone, ...publicUser } = account;
  void _email;
  void _phone;
  return publicUser;
}

export function allListings(state: AppState): Listing[] {
  return [...state.listings].sort((a, b) => b.createdAt - a.createdAt);
}

export function newestListings(state: AppState, count: number): Listing[] {
  return allListings(state).slice(0, count);
}

export function getListing(state: AppState, id: string): Listing | undefined {
  return state.listings.find((listing) => listing.id === id || listing.slug === id);
}

export function isMine(state: AppState, listing: Listing): boolean {
  return listing.ownerId === state.session?.accountId;
}

export function distanceTo(state: AppState, listing: Listing): number | null {
  if (listing.distanceKm != null) return listing.distanceKm;
  const account = currentAccount(state);
  const fromArea = account?.area || state.location;
  const fromCity = account?.city || state.location;
  return distanceBetween(fromArea, listing.area) ?? distanceBetween(fromCity, listing.city);
}

export function favoritesOf(state: AppState): string[] {
  return state.favorites[viewerKey(state)] ?? [];
}

export function isFavorite(state: AppState, listingId: string): boolean {
  return favoritesOf(state).includes(listingId);
}

export function requestsFor(state: AppState, accountId: string) {
  const sorted = [...state.requests].sort((a, b) => b.createdAt - a.createdAt);
  return {
    borrowing: sorted.filter((request) => request.borrowerId === accountId),
    lending: sorted.filter((request) => request.ownerId === accountId),
  };
}

export function pendingRequestFor(state: AppState, listingId: string, borrowerId: string): BorrowRequest | undefined {
  return state.requests.find(
    (request) =>
      request.listingId === listingId &&
      request.borrowerId === borrowerId &&
      ["pending", "accepted", "ready_for_pickup", "borrowed", "return_pending"].includes(request.status),
  );
}

export interface ThreadSummary {
  otherId: string;
  lastText: string;
  lastFromMe: boolean;
  lastAt: number;
}

export function threadsFor(state: AppState, accountId: string): ThreadSummary[] {
  return Object.entries(state.threads)
    .filter(([key, messages]) => key.split("__").includes(accountId) && messages.length > 0)
    .map(([key, messages]) => {
      const last = messages[messages.length - 1];
      const otherId = key.split("__").find((id) => id !== accountId) ?? accountId;
      return { otherId, lastText: last.text, lastFromMe: last.senderId === accountId, lastAt: last.sentAt };
    })
    .sort((a, b) => b.lastAt - a.lastAt);
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = { requests: true, messages: true };

export interface NotificationItem {
  id: string;
  kind: "request" | "message";
  text: string;
  href: string;
  at: number;
  unread: boolean;
}

export function notificationsFor(state: AppState, accountId: string): NotificationItem[] {
  const prefs = state.notificationPrefs[accountId] ?? DEFAULT_NOTIFICATION_PREFS;
  const seenAt = state.notificationsSeenAt[accountId] ?? 0;
  const name = (id: string) => getUser(state, id)?.name.split(" ")[0] ?? "Someone";
  const items: NotificationItem[] = [];

  if (prefs.requests) {
    for (const request of state.requests) {
      if (request.ownerId === accountId && request.status === "pending") {
        items.push({
          id: `n-${request.id}`,
          kind: "request",
          text: `${name(request.borrowerId)} wants to borrow your ${request.listingSnapshot.name}`,
          href: "/activity?tab=lending",
          at: request.createdAt,
          unread: request.createdAt > seenAt,
        });
      }
      if (request.borrowerId === accountId && ["accepted", "declined", "ready_for_pickup"].includes(request.status)) {
        items.push({
          id: `n-${request.id}-${request.status}`,
          kind: "request",
          text: `${name(request.ownerId)} updated your request for ${request.listingSnapshot.name}`,
          href: `/requests/${request.id}`,
          at: request.updatedAt,
          unread: request.updatedAt > seenAt,
        });
      }
    }
  }
  if (prefs.messages) {
    for (const thread of threadsFor(state, accountId)) {
      if (!thread.lastFromMe) {
        items.push({
          id: `n-msg-${thread.otherId}`,
          kind: "message",
          text: `${name(thread.otherId)}: ${thread.lastText}`,
          href: `/messages/${thread.otherId}`,
          at: thread.lastAt,
          unread: thread.lastAt > seenAt,
        });
      }
    }
  }
  return items.sort((a, b) => b.at - a.at);
}
