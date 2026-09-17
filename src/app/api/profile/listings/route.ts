import type { Filter } from "mongodb";
import { api, HttpError, ok } from "@/lib/server/http";
import { collections, type ListingDoc } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { listingToClient } from "@/lib/server/serializers";
import { requireSession } from "@/lib/server/session";

export const runtime = "nodejs";

type Cursor = { createdAt: string; id: string };

function encodeCursor(doc: ListingDoc): string {
  return Buffer.from(
    JSON.stringify({ createdAt: doc.createdAt.toISOString(), id: doc.id } satisfies Cursor),
  ).toString("base64url");
}

function decodeCursor(raw: string | null): Cursor | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Cursor;
    if (!value.createdAt || !value.id || Number.isNaN(Date.parse(value.createdAt))) return null;
    return value;
  } catch {
    return null;
  }
}

export const GET = api(async (request) => {
  const session = await requireSession(request);
  await enforceRateLimit(request, "profile-listings", { windowMs: 60_000, max: 90, userId: session.user.id });

  const url = new URL(request.url);
  const rawLimit = url.searchParams.get("limit");
  const limit = rawLimit === null ? 30 : Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new HttpError(400, "Listing page size must be between 1 and 50.", "invalid_limit");
  }
  const rawCursor = url.searchParams.get("cursor");
  const cursor = decodeCursor(rawCursor);
  if (rawCursor && !cursor) throw new HttpError(400, "Invalid listing cursor.", "invalid_cursor");

  const query: Filter<ListingDoc> = {
    ownerId: session.user.id,
    status: { $ne: "deleted" },
  };
  if (cursor) {
    const cursorDate = new Date(cursor.createdAt);
    query.$or = [
      { createdAt: { $lt: cursorDate } },
      { createdAt: cursorDate, id: { $lt: cursor.id } },
    ];
  }

  const docs = await collections.listings
    .find(query)
    .sort({ createdAt: -1, id: -1 })
    .limit(limit + 1)
    .toArray();
  const hasMore = docs.length > limit;
  const page = hasMore ? docs.slice(0, limit) : docs;

  return ok({
    items: page.map((doc) => listingToClient(doc, 0)),
    nextCursor: hasMore && page.length ? encodeCursor(page[page.length - 1]) : null,
  });
});
