import { api, ok } from "@/lib/server/http";
import { collections } from "@/lib/server/models";
import { ensureProfile } from "@/lib/server/profiles";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { accountToClient, listingToClient, messageToClient, publicUserToClient, requestToClient } from "@/lib/server/serializers";
import { getSession } from "@/lib/server/session";
import type { Account, PublicUser } from "@/lib/types";

export const runtime = "nodejs";

function asAccount(user: PublicUser): Account {
  return { ...user, email: "", phone: "" };
}

export const GET = api(async (request) => {
  const session = await getSession(request);
  await enforceRateLimit(request, "bootstrap", {
    windowMs: 60_000,
    max: 90,
    ...(session ? { userId: session.user.id } : {}),
  });

  const publicListings = await collections.listings.find({ status: "active" }).sort({ createdAt: -1 }).limit(30).toArray();
  if (!session) {
    const ownerIds = [...new Set(publicListings.map((listing) => listing.ownerId))];
    const [users, profiles] = await Promise.all([
      collections.authUsers.find({ id: { $in: ownerIds } }).toArray(),
      collections.profiles.find({ _id: { $in: ownerIds } }).toArray(),
    ]);
    const profileMap = new Map(profiles.map((profile) => [profile._id, profile]));
    const accounts = Object.fromEntries(users.flatMap((user) => {
      const profile = profileMap.get(user.id);
      return profile ? [[user.id, asAccount(publicUserToClient(user, profile))]] : [];
    }));
    const response = ok({
      session: null,
      accounts,
      listings: publicListings.map((listing) => listingToClient(listing)),
      favorites: [],
      recentlyViewed: [],
      requests: [],
      threads: {},
      notificationPrefs: null,
      notificationsSeenAt: 0,
      location: "Mumbai",
    });
    response.headers.set("cache-control", "public, s-maxage=20, stale-while-revalidate=60");
    return response;
  }

  const me = session.user.id;
  const profile = await ensureProfile(session);
  const [authUser, favorites, recentViews, requests, conversations, ownListings] = await Promise.all([
    collections.authUsers.findOne({ id: me }),
    collections.favorites.find({ userId: me }).sort({ createdAt: -1 }).limit(200).toArray(),
    collections.recentViews.find({ userId: me }).sort({ viewedAt: -1 }).limit(20).toArray(),
    collections.requests.find({ $or: [{ ownerId: me }, { borrowerId: me }] }).sort({ createdAt: -1 }).limit(100).toArray(),
    collections.conversations.find({ participantIds: me }).sort({ lastMessageAt: -1 }).limit(50).toArray(),
    collections.listings.find({ ownerId: me, status: { $ne: "deleted" } }).sort({ createdAt: -1 }).limit(100).toArray(),
  ]);
  if (!authUser) throw new Error("Authenticated user record is missing.");

  const lastMessages = await Promise.all(
    conversations.map((conversation) =>
      collections.messages.find({ conversationId: conversation.id }).sort({ createdAt: -1 }).limit(1).next(),
    ),
  );
  const extraListingIds = new Set([
    ...favorites.map((favorite) => favorite.listingId),
    ...recentViews.map((view) => view.listingId),
    ...requests.map((item) => item.listingId),
  ]);
  const extraListings = extraListingIds.size
    ? await collections.listings.find({ id: { $in: [...extraListingIds] }, status: { $ne: "deleted" } }).toArray()
    : [];
  const listingMap = new Map([...publicListings, ...ownListings, ...extraListings].map((listing) => [listing.id, listing]));
  const listingDocs = [...listingMap.values()];

  const relevantUserIds = new Set<string>([
    me,
    ...listingDocs.map((listing) => listing.ownerId),
    ...requests.flatMap((item) => [item.ownerId, item.borrowerId]),
    ...conversations.flatMap((conversation) => conversation.participantIds),
  ]);
  const [users, profiles] = await Promise.all([
    collections.authUsers.find({ id: { $in: [...relevantUserIds] } }).toArray(),
    collections.profiles.find({ _id: { $in: [...relevantUserIds] } }).toArray(),
  ]);
  const profileMap = new Map(profiles.map((item) => [item._id, item]));
  const accounts: Record<string, Account> = {};
  for (const user of users) {
    const userProfile = profileMap.get(user.id);
    if (!userProfile) continue;
    accounts[user.id] = user.id === me ? accountToClient(user, userProfile) : asAccount(publicUserToClient(user, userProfile));
  }

  const threads: Record<string, ReturnType<typeof messageToClient>[]> = {};
  conversations.forEach((conversation, index) => {
    const message = lastMessages[index];
    if (message) threads[conversation.participantsKey] = [messageToClient(message)];
  });

  return ok({
    session: { accountId: me },
    accounts,
    listings: listingDocs.map((listing) => listingToClient(listing)),
    favorites: favorites.map((favorite) => favorite.listingId),
    recentlyViewed: recentViews.map((view) => view.listingId),
    requests: requests.map(requestToClient),
    threads,
    notificationPrefs: profile.notificationPrefs,
    notificationsSeenAt: profile.notificationsSeenAt?.getTime() ?? 0,
    location: profile.area || "Mumbai",
  });
});
