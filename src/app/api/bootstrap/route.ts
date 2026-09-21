import { ACTIVE_DISPUTE_STATUSES } from "@/lib/trust-config";
import { api, ok } from "@/lib/server/http";
import { collections } from "@/lib/server/models";
import { ensureProfile } from "@/lib/server/profiles";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { listingToClient, messageToClient, requestToClient } from "@/lib/server/serializers";
import { getSession } from "@/lib/server/session";
import { accountFor, projectPublicUsers } from "@/lib/server/trust-profile";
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

  const publicListings = await collections.listings
    .find({ status: "active" })
    .sort({ createdAt: -1 })
    .limit(30)
    .toArray();
  if (!session) {
    const ownerIds = [...new Set(publicListings.map((listing) => listing.ownerId))];
    const [users, profiles] = await Promise.all([
      collections.authUsers.find({ id: { $in: ownerIds } }).toArray(),
      collections.profiles.find({ _id: { $in: ownerIds } }).toArray(),
    ]);
    const projected = await projectPublicUsers(users, profiles);
    const accounts = Object.fromEntries(Object.entries(projected).map(([id, user]) => [id, asAccount(user)]));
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
    collections.requests
      .find({ $or: [{ ownerId: me }, { borrowerId: me }] })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray(),
    collections.conversations.find({ participantIds: me }).sort({ lastMessageAt: -1 }).limit(50).toArray(),
    collections.listings
      .find({ ownerId: me, status: { $ne: "deleted" } })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray(),
  ]);
  if (!authUser) throw new Error("Authenticated user record is missing.");

  const [lastMessages, exchanges] = await Promise.all([
    Promise.all(
      conversations.map((conversation) =>
        collections.messages.find({ conversationId: conversation.id }).sort({ createdAt: -1 }).limit(1).next(),
      ),
    ),
    requests.length
      ? collections.exchanges.find({ requestId: { $in: requests.map((item) => item.id) } }).toArray()
      : [],
  ]);
  const exchangeByRequest = new Map(exchanges.map((exchange) => [exchange.requestId, exchange]));
  const disputes = exchanges.length
    ? await collections.disputes
        .find({ exchangeId: { $in: exchanges.map((item) => item.id) }, status: { $in: [...ACTIVE_DISPUTE_STATUSES] } })
        .toArray()
    : [];
  const disputed = new Set(disputes.map((item) => item.exchangeId));

  const extraListingIds = new Set([
    ...favorites.map((favorite) => favorite.listingId),
    ...recentViews.map((view) => view.listingId),
    ...requests.map((item) => item.listingId),
  ]);
  const extraListings = extraListingIds.size
    ? await collections.listings.find({ id: { $in: [...extraListingIds] }, status: { $ne: "deleted" } }).toArray()
    : [];
  const listingMap = new Map(
    [...publicListings, ...ownListings, ...extraListings].map((listing) => [listing.id, listing]),
  );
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
  const projected = await projectPublicUsers(users, profiles, new Set([me]));
  const accounts: Record<string, Account> = Object.fromEntries(
    Object.entries(projected).map(([id, user]) => [id, asAccount(user)]),
  );
  accounts[me] = await accountFor(authUser, profile);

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
    requests: requests.map((item) => {
      const exchange = exchangeByRequest.get(item.id);
      return requestToClient(item, exchange, exchange ? disputed.has(exchange.id) : false);
    }),
    threads,
    notificationPrefs: profile.notificationPrefs,
    notificationsSeenAt: profile.notificationsSeenAt?.getTime() ?? 0,
    location: profile.area || "Mumbai",
  });
});
