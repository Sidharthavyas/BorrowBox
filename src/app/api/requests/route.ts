import { ObjectId, type Filter } from "mongodb";
import { calculateBorrowCost } from "@/lib/pricing";
import { daysBetween, todayInTimeZone } from "@/lib/dates";
import { api, created, HttpError, ok, readJson } from "@/lib/server/http";
import { mongoClient } from "@/lib/server/db";
import { audit } from "@/lib/server/audit";
import { persistMessage } from "@/lib/server/messaging";
import { logger } from "@/lib/server/logger";
import { collections, type BorrowRequestDoc } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { publicUserToClient, requestToClient } from "@/lib/server/serializers";
import { requireVerifiedSession } from "@/lib/server/session";
import { requestCreateSchema } from "@/lib/server/validation";

export const runtime = "nodejs";
type RequestCursor = { createdAt: string; id: string };

function encodeRequestCursor(doc: BorrowRequestDoc): string {
  return Buffer.from(
    JSON.stringify({ createdAt: doc.createdAt.toISOString(), id: doc.id } satisfies RequestCursor),
  ).toString("base64url");
}

function decodeRequestCursor(raw: string | null): RequestCursor | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as RequestCursor;
    if (!value.createdAt || !value.id || Number.isNaN(Date.parse(value.createdAt))) return null;
    return value;
  } catch {
    return null;
  }
}

function todayIso(): string {
  return todayInTimeZone("Asia/Kolkata");
}

function validateDates(startDate: string, endDate: string) {
  const days = daysBetween(startDate, endDate);
  if (startDate < todayIso()) throw new HttpError(400, "Pick-up date cannot be in the past.", "invalid_dates");
  if (days <= 0) throw new HttpError(400, "Return date must be after the pick-up date.", "invalid_dates");
  if (days > 30) throw new HttpError(400, "Borrowing is limited to 30 days per request.", "invalid_dates");
  return days;
}

async function userMap(ids: string[]) {
  const [users, profiles] = await Promise.all([
    collections.authUsers.find({ id: { $in: ids } }).toArray(),
    collections.profiles.find({ _id: { $in: ids } }).toArray(),
  ]);
  const byProfile = new Map(profiles.map((profile) => [profile._id, profile]));
  return Object.fromEntries(users.flatMap((user) => {
    const profile = byProfile.get(user.id);
    return profile ? [[user.id, publicUserToClient(user, profile)]] : [];
  }));
}

export const GET = api(async (request) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "request-list", { windowMs: 60_000, max: 60, userId: session.user.id });

  await collections.requests.updateMany(
    {
      status: "pending",
      startDate: { $lt: todayIso() },
      $or: [{ ownerId: session.user.id }, { borrowerId: session.user.id }],
    },
    { $set: { status: "expired", updatedAt: new Date() } },
  );

  const url = new URL(request.url);
  const rawLimit = url.searchParams.get("limit");
  const limit = rawLimit === null ? 50 : Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new HttpError(400, "Request page size must be between 1 and 100.", "invalid_limit");
  }
  const rawCursor = url.searchParams.get("cursor");
  const cursor = decodeRequestCursor(rawCursor);
  if (rawCursor && !cursor) throw new HttpError(400, "Invalid request cursor.", "invalid_cursor");

  const participant: Filter<BorrowRequestDoc> = {
    $or: [{ ownerId: session.user.id }, { borrowerId: session.user.id }],
  };
  const query: Filter<BorrowRequestDoc> = cursor
    ? {
        $and: [
          participant,
          {
            $or: [
              { createdAt: { $lt: new Date(cursor.createdAt) } },
              { createdAt: new Date(cursor.createdAt), id: { $lt: cursor.id } },
            ],
          },
        ],
      }
    : participant;

  const docs = await collections.requests
    .find(query)
    .sort({ createdAt: -1, id: -1 })
    .limit(limit + 1)
    .toArray();
  const hasMore = docs.length > limit;
  const page = hasMore ? docs.slice(0, limit) : docs;
  const users = await userMap([...new Set(page.flatMap((doc) => [doc.ownerId, doc.borrowerId]))]);
  return ok({
    items: page.map(requestToClient),
    users,
    nextCursor: hasMore && page.length ? encodeRequestCursor(page[page.length - 1]) : null,
  });
});

export const POST = api(async (request) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "request-create", { windowMs: 60 * 60_000, max: 24, userId: session.user.id });
  const input = requestCreateSchema.parse(await readJson(request));
  const days = validateDates(input.startDate, input.endDate);

  let doc: BorrowRequestDoc | undefined;
  const dbSession = mongoClient.startSession();
  try {
    doc = await dbSession.withTransaction(async () => {
      const listing = await collections.listings.findOne(
        { id: input.listingId, status: "active" },
        { session: dbSession },
      );
      if (!listing) throw new HttpError(404, "This listing is no longer available.", "not_found");
      if (listing.ownerId === session.user.id) {
        throw new HttpError(400, "You cannot borrow your own listing.", "own_listing");
      }

      // Serialize request creation with acceptance for this listing. This prevents a
      // request from being inserted against dates that are being committed at the same time.
      const touched = await collections.listings.updateOne(
        { id: listing.id, status: "active" },
        { $inc: { bookingVersion: 1 } },
        { session: dbSession },
      );
      if (touched.modifiedCount !== 1) {
        throw new HttpError(409, "This listing changed while your request was being created.", "listing_changed");
      }

      const committed = await collections.requests.findOne(
        {
          listingId: listing.id,
          status: { $in: ["accepted", "ready_for_pickup", "borrowed", "return_pending"] },
          startDate: { $lt: input.endDate },
          endDate: { $gt: input.startDate },
        },
        { session: dbSession },
      );
      if (committed) {
        throw new HttpError(409, "This item is already committed for part of those dates.", "dates_unavailable");
      }

      const existing = await collections.requests.findOne(
        {
          listingId: listing.id,
          borrowerId: session.user.id,
          status: { $in: ["pending", "accepted", "ready_for_pickup", "borrowed", "return_pending"] },
          startDate: { $lt: input.endDate },
          endDate: { $gt: input.startDate },
        },
        { session: dbSession },
      );
      if (existing) {
        throw new HttpError(409, "You already have an overlapping request for this item.", "duplicate_request");
      }

      const cost = calculateBorrowCost(listing.pricePerDay, listing.deposit, days);
      const now = new Date();
      const nextDoc: BorrowRequestDoc = {
        _id: new ObjectId(),
        id: crypto.randomUUID(),
        listingId: listing.id,
        listingSnapshot: {
          name: listing.name,
          art: listing.art,
          pricePerDay: listing.pricePerDay,
          image: listing.images[0],
        },
        borrowerId: session.user.id,
        ownerId: listing.ownerId,
        startDate: input.startDate,
        endDate: input.endDate,
        days,
        rental: cost.rental,
        deposit: cost.deposit,
        status: "pending",
        message: input.message,
        createdAt: now,
        updatedAt: now,
      };
      await collections.requests.insertOne(nextDoc, { session: dbSession });
      return nextDoc;
    });
  } finally {
    await dbSession.endSession();
  }
  if (!doc) throw new Error("Borrow request transaction completed without a request document.");
  if (input.message) {
    try {
      await persistMessage(session.user.id, doc.ownerId, input.message);
    } catch (error) {
      logger.error("request_opening_message_failed", {
        requestId: doc.id,
        error: error instanceof Error ? error.message : "unknown",
      });
    }
  }
  await audit({ actorId: session.user.id, action: "request.created", targetType: "borrowRequest", targetId: doc.id });
  return created({ request: requestToClient(doc) });
});
