import { ObjectId } from "mongodb";
import { todayInTimeZone } from "@/lib/dates";
import { riskTierFor } from "@/lib/risk-tier";
import { api, HttpError, ok, readJson } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { mongoClient } from "@/lib/server/db";
import { hasActiveDispute } from "@/lib/server/exchange-lifecycle";
import { collections, type BorrowRequestDoc, type ExchangeVerificationDoc } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { requestToClient } from "@/lib/server/serializers";
import { requireVerifiedSession } from "@/lib/server/session";
import { loadPublicUsers } from "@/lib/server/trust-profile";
import { publicIdSchema, requestTransitionSchema } from "@/lib/server/validation";
import { getRequestTransition, isAllowedRequestActor } from "@/lib/request-state";

export const runtime = "nodejs";

async function idFrom(context: unknown) {
  const params = await (context as { params: Promise<{ id: string }> }).params;
  return publicIdSchema.parse(params.id);
}

async function counterpartUsers(doc: BorrowRequestDoc, viewerId: string) {
  return loadPublicUsers([doc.ownerId, doc.borrowerId], new Set([viewerId]));
}

function emptyVerification(): ExchangeVerificationDoc {
  return {
    startedAt: null,
    startedBy: null,
    conditionConfirmedAt: null,
    challenge: null,
    verifiedAt: null,
    verifiedBy: null,
    method: null,
  };
}

async function responseFor(doc: BorrowRequestDoc, viewerId: string) {
  const exchange = await collections.exchanges.findOne({ requestId: doc.id });
  const open = exchange ? await hasActiveDispute(exchange.id) : false;
  return { request: requestToClient(doc, exchange, open), users: await counterpartUsers(doc, viewerId) };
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
  return ok(await responseFor(doc, session.user.id));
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
  const input = requestTransitionSchema.parse(await readJson(request));
  const { action } = input;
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

  if (action === "cancel" && ["accepted", "ready_for_pickup"].includes(current.status)) {
    const reason = input.reason?.trim();
    if (!reason) throw new HttpError(400, "Add a brief cancellation reason.", "cancellation_reason_required");
    const now = new Date();
    const updated = await collections.requests.updateOne(
      { id, status: current.status },
      {
        $set: {
          status: "cancelled",
          cancellationReason: reason,
          cancelledAt: now,
          cancelledBy: session.user.id,
          updatedAt: now,
        },
      },
    );
    if (updated.modifiedCount !== 1) throw new HttpError(409, "This request has already changed.", "stale_request");
    await audit({
      actorId: session.user.id,
      action: "request.cancelled_after_acceptance",
      targetType: "borrowRequest",
      targetId: id,
      metadata: { previousStatus: current.status },
    });
  } else if (action === "accept") {
    assertActor(current, session.user.id, rule.actor);
    if (current.status !== rule.from)
      throw new HttpError(409, `This request cannot move from ${current.status} to ${rule.to}.`, "invalid_transition");
    const dbSession = mongoClient.startSession();
    try {
      await dbSession.withTransaction(async () => {
        const fresh = await collections.requests.findOne({ id, status: "pending" }, { session: dbSession });
        if (!fresh) throw new HttpError(409, "This request has already changed.", "stale_request");
        const listing = await collections.listings.findOne(
          { id: fresh.listingId, ownerId: session.user.id, status: "active" },
          { session: dbSession },
        );
        if (!listing) throw new HttpError(409, "The listing is not available for acceptance.", "listing_unavailable");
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
        if (overlap)
          throw new HttpError(409, "Those dates were already accepted for another borrower.", "double_booking");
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
            riskTier: riskTierFor(fresh.listingSnapshot.pricePerDay, fresh.deposit),
            pickupAt: null,
            returnedAt: null,
            pickupEvidence: [],
            returnEvidence: [],
            pickupCondition: null,
            returnCondition: null,
            handover: emptyVerification(),
            returnVerification: emptyVerification(),
            returnStartedAt: null,
            returnConfirmBy: null,
            overdueAt: null,
            completionMethod: null,
            depositRecord: {
              agreedAmount: fresh.deposit,
              borrowerGivenAt: null,
              lenderReceivedAt: null,
              lenderReturnedAt: null,
              borrowerReceivedAt: null,
            },
            completedAt: null,
            createdAt: now,
            updatedAt: now,
          },
          { session: dbSession },
        );
        await audit(
          { actorId: session.user.id, action: "request.accept", targetType: "borrowRequest", targetId: id },
          { session: dbSession, strict: true },
        );
      });
    } finally {
      await dbSession.endSession();
    }
  } else if (action === "ready") {
    assertActor(current, session.user.id, rule.actor);
    if (current.status !== rule.from)
      throw new HttpError(409, `This request cannot move from ${current.status} to ${rule.to}.`, "invalid_transition");
    const dbSession = mongoClient.startSession();
    try {
      await dbSession.withTransaction(async () => {
        const now = new Date();
        const updated = await collections.requests.updateOne(
          { id, status: "accepted", ownerId: session.user.id },
          { $set: { status: "ready_for_pickup", updatedAt: now } },
          { session: dbSession },
        );
        if (updated.modifiedCount !== 1) throw new HttpError(409, "This request has already changed.", "stale_request");
        const exchange = await collections.exchanges.updateOne(
          { requestId: id, pickupAt: null },
          { $set: { "handover.startedAt": now, "handover.startedBy": session.user.id, updatedAt: now } },
          { session: dbSession },
        );
        if (exchange.modifiedCount !== 1)
          throw new HttpError(409, "The handover could not start safely.", "exchange_conflict");
        const exchangeDoc = await collections.exchanges.findOne(
          { requestId: id },
          { session: dbSession, projection: { id: 1 } },
        );
        await audit(
          {
            actorId: session.user.id,
            action: "handover.started",
            targetType: "exchange",
            targetId: exchangeDoc?.id,
            metadata: { requestId: id },
          },
          { session: dbSession, strict: true },
        );
      });
    } finally {
      await dbSession.endSession();
    }
  } else {
    assertActor(current, session.user.id, rule.actor);
    if (current.status !== rule.from)
      throw new HttpError(409, `This request cannot move from ${current.status} to ${rule.to}.`, "invalid_transition");
    const now = new Date();
    const update =
      action === "cancel"
        ? {
            status: rule.to,
            cancelledAt: now,
            cancelledBy: session.user.id,
            cancellationReason: input.reason?.trim() || null,
            updatedAt: now,
          }
        : { status: rule.to, updatedAt: now };
    const updated = await collections.requests.updateOne({ id, status: rule.from }, { $set: update });
    if (updated.modifiedCount !== 1) throw new HttpError(409, "This request has already changed.", "stale_request");
    await audit({ actorId: session.user.id, action: `request.${action}`, targetType: "borrowRequest", targetId: id });
  }

  const doc = await collections.requests.findOne({ id });
  if (!doc) throw new Error("Request disappeared after transition.");
  return ok(await responseFor(doc, session.user.id));
});
