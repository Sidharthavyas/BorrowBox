import type { FavoriteDoc, ListingDoc } from "@/lib/server/models";
import type { Filter } from "mongodb";
import { api, HttpError, ok } from "@/lib/server/http";
import { collections } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { listingToClient, publicUserToClient } from "@/lib/server/serializers";
import { requireSession } from "@/lib/server/session";

export const runtime = "nodejs";

type Cursor = { createdAt: string; listingId: string };

function encodeCursor(doc: FavoriteDoc): string {
  return Buffer.from(
    JSON.stringify({ createdAt: doc.createdAt.toISOString(), listingId: doc.listingId } satisfies Cursor),
  ).toString("base64url");
}

function decodeCursor(raw: string | null): Cursor | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Cursor;
    if (!value.createdAt || !value.listingId || Number.isNaN(Date.parse(value.createdAt))) return null;
    return value;
  } catch {
    return null;
  }
}

async function usersFor(listings: ListingDoc[]) {
  const ids = [...new Set(listings.map((listing) => listing.ownerId))];
  if (!ids.length) return {};
  const [users, profiles] = await Promise.all([
    collections.authUsers.find({ id: { $in: ids } }).toArray(),
    collections.profiles.find({ _id: { $in: ids } }).toArray(),
  ]);
  const profileMap = new Map(profiles.map((profile) => [profile._id, profile]));
  return Object.fromEntries(
    users.flatMap((user) => {
      const profile = profileMap.get(user.id);
      return profile ? [[user.id, publicUserToClient(user, profile)]] : [];
    }),
  );
}

export const GET = api(async (request) => {
  const session = await requireSession(request);
  await enforceRateLimit(request, "profile-saved", { windowMs: 60_000, max: 90, userId: session.user.id });

  const url = new URL(request.url);
  const rawLimit = url.searchParams.get("limit");
  const limit = rawLimit === null ? 30 : Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new HttpError(400, "Saved-item page size must be between 1 and 50.", "invalid_limit");
  }
  const rawCursor = url.searchParams.get("cursor");
  const cursor = decodeCursor(rawCursor);
  if (rawCursor && !cursor) throw new HttpError(400, "Invalid saved-item cursor.", "invalid_cursor");

  const query: Filter<FavoriteDoc> = { userId: session.user.id };
  if (cursor) {
    const cursorDate = new Date(cursor.createdAt);
    query.$or = [
      { createdAt: { $lt: cursorDate } },
      { createdAt: cursorDate, listingId: { $lt: cursor.listingId } },
    ];
  }

  const favorites = await collections.favorites
    .find(query)
    .sort({ createdAt: -1, listingId: -1 })
    .limit(limit + 1)
    .toArray();
  const hasMore = favorites.length > limit;
  const page = hasMore ? favorites.slice(0, limit) : favorites;
  const listingIds = page.map((favorite) => favorite.listingId);
  const listingDocs = listingIds.length
    ? await collections.listings.find({ id: { $in: listingIds }, status: "active" }).toArray()
    : [];
  const listingMap = new Map(listingDocs.map((listing) => [listing.id, listing]));
  const orderedListings = listingIds.flatMap((id) => {
    const listing = listingMap.get(id);
    return listing ? [listing] : [];
  });

  return ok({
    items: orderedListings.map((listing) => listingToClient(listing)),
    users: await usersFor(orderedListings),
    favoriteIds: page.map((favorite) => favorite.listingId),
    nextCursor: hasMore && page.length ? encodeCursor(page[page.length - 1]) : null,
  });
});
