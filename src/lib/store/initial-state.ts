import type { AppState } from "@/lib/types";

/**
 * Empty client cache. Real account and marketplace data hydrates from `/api/bootstrap`.
 * Only device UX preferences and unfinished listing drafts are persisted locally.
 */
export function createInitialState(): AppState {
  return {
    version: 2,
    onboarded: false,
    location: "Mumbai",
    session: null,
    accounts: {},
    listings: [],
    favorites: {},
    recentlyViewed: {},
    drafts: {},
    requests: [],
    threads: {},
    notificationPrefs: {},
    notificationsSeenAt: {},
  };
}
