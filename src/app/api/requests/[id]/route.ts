import { ObjectId } from "mongodb";
import { todayInTimeZone } from "@/lib/dates";
import { api, HttpError, ok, readJson } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { mongoClient } from "@/lib/server/db";
import { collections, type BorrowRequestDoc } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { publicUserToClient, requestToClient } from "@/lib/server/serializers";
import { requireVerifiedSession } from "@/lib/server/session";
import { publicIdSchema, requestTransitionSchema } from "@/lib/server/validation";
import { getRequestTransition, isAllowedRequestActor } from "@/lib/request-state";

export const runtime = "nodejs";

async function idFrom(context: unknown) {
  const params = await (context as { params: Promise<{ id: string }> }).params;
  return publicIdSchema.parse(params.id);
}

async function counterpartUsers(doc: BorrowRequestDoc) {
  const ids = [doc.ownerId, doc.borrowerId];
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

export const GET = api(async (request, context) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "request-read", { windowMs: 60_000, max: 120, userId: session.user.id });
  const id = await idFrom(context);
  let doc = await collections.requests.findOne({ id });
  if (!doc) throw new HttpError(404, "Request not found.", "not_found");
  if (doc.ownerId !== session.user.id && doc.borrowerId !== session.user.id) {
    throw new HttpError(403, "You cannot view this request.", "forbidden");
  }
  if (doc.status === "pending" && doc.startDate < todayInTimeZone("Asia/Kolkata")) {
    const now = new Date();
    await collections.requests.updateOne(
      { id: doc.id, status: "pending" },
      { $set: { status: "expired", updatedAt: now } },
    );
    doc = { ...doc, status: "expired", updatedAt: now };
  }
  return ok({ request: requestToClient(doc), users: await counterpartUsers(doc) });
});

function assertActor(doc: BorrowRequestDoc, userId: string, actor: "owner" | "borrower") {
  if (!isAllowedRequestActor(userId, doc.ownerId, doc.borrowerId, actor)) {
    throw new HttpError(403, "You are not allowed to perform this request action.", "forbidden");
  }
}

export const PATCH = api(async (request, context) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "request-transition", { windowMs: 60_000, max: 60, userId: session.user.id });
  const id = await idFrom(context);
  const { action } = requestTransitionSchema.parse(await readJson(request));
  const rule = getRequestTransition(action);
  const current = await collections.requests.findOne({ id });
  if (!current) throw new HttpError(404, "Request not found.", "not_found");
  if (current.ownerId !== session.user.id && current.borrowerId !== session.user.id) {
    throw new HttpError(403, "You cannot modify this request.", "forbidden");
  }
  if (current.status === "pending" && current.startDate < todayInTimeZone("Asia/Kolkata")) {
    await collections.requests.updateOne(
      { id: current.id, status: "pending" },
      { $set: { status: "expired", updatedAt: new Date() } },
    );
    throw new HttpError(409, "This request expired because its pick-up date has passed.", "request_expired");
  }
  assertActor(current, session.user.id, rule.actor);
  if (current.status !== rule.from) {
    throw new HttpError(409, `This request cannot move from ${current.status} to ${rule.to}.`, "invalid_transition");
  }

  if (action === "accept") {
    const dbSession = mongoClient.startSession();
    try {
      await dbSession.withTransaction(async () => {
        const fresh = await collections.requests.findOne({ id, status: "pending" }, { session: dbSession });
        if (!fresh) throw new HttpError(409, "This request has already changed.", "stale_request");
        const listing = await collections.listings.findOne({ id: fresh.listingId, ownerId: session.user.id, status: "active" }, { session: dbSession });
        if (!listing) throw new HttpError(409, "The listing is not available for acceptance.", "listing_unavailable");
        // Touch the listing inside the transaction so concurrent accepts for the same item serialize.
        await collections.listings.updateOne(
          { id: fresh.listingId, ownerId: session.user.id, status: "active" },
          { $inc: { bookingVersion: 1 } },
          { session: dbSession },
        );
        const overlap = await collections.requests.findOne(
          {
            id: { $ne: fresh.id },
            listingId: fresh.listingId,
            status: { $in: ["accepted", "ready_for_pickup", "borrowed", "return_pending"] },
            startDate: { $lt: fresh.endDate },
            endDate: { $gt: fresh.startDate },
          },
          { session: dbSession },
        );
        if (overlap) throw new HttpError(409, "Those dates were already accepted for another borrower.", "double_booking");
        const now = new Date();
        const updated = await collections.requests.updateOne(
          { id: fresh.id, status: "pending" },
          { $set: { status: "accepted", updatedAt: now } },
          { session: dbSession },
        );
        if (updated.modifiedCount !== 1) throw new HttpError(409, "This request has already changed.", "stale_request");
        await collections.requests.updateMany(
          {
            id: { $ne: fresh.id },
            listingId: fresh.listingId,
            status: "pending",
            startDate: { $lt: fresh.endDate },
            endDate: { $gt: fresh.startDate },
          },
          { $set: { status: "declined", updatedAt: now } },
          { session: dbSession },
        );
        await collections.exchanges.insertOne(
          {
            _id: new ObjectId(),
            id: crypto.randomUUID(),
            requestId: fresh.id,
            listingId: fresh.listingId,
            borrowerId: fresh.borrowerId,
            ownerId: fresh.ownerId,
            pickupAt: null,
            returnedAt: null,
            pickupEvidence: [],
            returnEvidence: [],
            completedAt: null,
            createdAt: now,
            updatedAt: now,
          },
          { session: dbSession },
        );
      });
    } finally {
      await dbSession.endSession();
    }
  } else if (action === "borrowed") {
    const dbSession = mongoClient.startSession();
    try {
      await dbSession.withTransaction(async () => {
        const now = new Date();
        const updated = await collections.requests.updateOne(
          { id, status: "ready_for_pickup", borrowerId: session.user.id },
          { $set: { status: "borrowed", updatedAt: now } },
          { session: dbSession },
        );
        if (updated.modifiedCount !== 1) throw new HttpError(409, "This request has already changed.", "stale_request");
        const exchange = await collections.exchanges.updateOne(
          { requestId: id, pickupAt: null },
          { $set: { pickupAt: now, updatedAt: now } },
          { session: dbSession },
        );
        if (exchange.modifiedCount !== 1) throw new HttpError(409, "The exchange could not be started safely.", "exchange_conflict");
      });
    } finally {
      await dbSession.endSession();
    }
  } else if (action === "complete") {
    const dbSession = mongoClient.startSession();
    try {
      await dbSession.withTransaction(async () => {
        const now = new Date();
        const fresh = await collections.requests.findOne(
          { id, status: "return_pending", ownerId: session.user.id },
          { session: dbSession },
        );
        if (!fresh) throw new HttpError(409, "This request has already changed.", "stale_request");

        const exchange = await collections.exchanges.updateOne(
          { requestId: id, completedAt: null },
          { $set: { returnedAt: now, completedAt: now, updatedAt: now } },
          { session: dbSession },
        );
        if (exchange.modifiedCount !== 1) throw new HttpError(409, "The exchange was already completed.", "exchange_conflict");

        const updated = await collections.requests.updateOne(
          { id, status: "return_pending" },
          { $set: { status: "completed", updatedAt: now } },
          { session: dbSession },
        );
        if (updated.modifiedCount !== 1) throw new HttpError(409, "This request has already changed.", "stale_request");

        await Promise.all([
          collections.profiles.updateOne(
            { _id: fresh.ownerId },
            { $inc: { exchanges: 1, lent: 1 }, $set: { updatedAt: now } },
            { session: dbSession },
          ),
          collections.profiles.updateOne(
            { _id: fresh.borrowerId },
            { $inc: { exchanges: 1, borrowed: 1 }, $set: { updatedAt: now } },
            { session: dbSession },
          ),
        ]);
      });
    } finally {
      await dbSession.endSession();
    }
  } else {
    const now = new Date();
    const updated = await collections.requests.updateOne(
      { id, status: rule.from },
      { $set: { status: rule.to, updatedAt: now } },
    );
    if (updated.modifiedCount !== 1) throw new HttpError(409, "This request has already changed.", "stale_request");
  }

  const doc = await collections.requests.findOne({ id });
  if (!doc) throw new Error("Request disappeared after transition.");
  await audit({
    actorId: session.user.id,
    action: `request.${action}`,
    targetType: "borrowRequest",
    targetId: id,
  });
  return ok({ request: requestToClient(doc) });
});
