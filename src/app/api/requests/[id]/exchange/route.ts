import { TRUST_CONFIG } from "@/lib/trust-config";
import { api, HttpError, ok, readJson } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { mongoClient } from "@/lib/server/db";
import { evidenceImages } from "@/lib/server/evidence";
import { completeExchangeRecords, hasActiveDispute } from "@/lib/server/exchange-lifecycle";
import { checkPin, createPinChallenge, type PinCheck } from "@/lib/server/exchange-pin";
import { collections, type BorrowRequestDoc, type ExchangeDoc } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { requestToClient } from "@/lib/server/serializers";
import { requireVerifiedSession } from "@/lib/server/session";
import { exchangeActionSchema, publicIdSchema } from "@/lib/server/validation";

export const runtime = "nodejs";

async function idFrom(context: unknown) {
  const params = await (context as { params: Promise<{ id: string }> }).params;
  return publicIdSchema.parse(params.id);
}

function participantRole(request: BorrowRequestDoc, userId: string): "owner" | "borrower" {
  if (request.ownerId === userId) return "owner";
  if (request.borrowerId === userId) return "borrower";
  throw new HttpError(403, "You cannot modify this exchange.", "forbidden");
}

async function currentPair(requestId: string, userId: string) {
  const request = await collections.requests.findOne({ id: requestId });
  if (!request) throw new HttpError(404, "Request not found.", "not_found");
  const role = participantRole(request, userId);
  const exchange = await collections.exchanges.findOne({ requestId });
  if (!exchange) throw new HttpError(409, "The exchange has not started.", "exchange_missing");
  return { request, exchange, role };
}

async function responseRequest(requestId: string) {
  const [request, exchange] = await Promise.all([
    collections.requests.findOne({ id: requestId }),
    collections.exchanges.findOne({ requestId }),
  ]);
  if (!request || !exchange) throw new Error("Exchange response could not be loaded.");
  return requestToClient(request, exchange, await hasActiveDispute(exchange.id));
}

function pinFailure(result: Exclude<PinCheck, "valid">): HttpError {
  if (result === "expired")
    return new HttpError(410, "This PIN expired. Ask the other person to generate a new one.", "pin_expired");
  if (result === "used") return new HttpError(409, "This PIN has already been used.", "pin_used");
  if (result === "locked") return new HttpError(429, "Too many incorrect attempts. Generate a new PIN.", "pin_locked");
  return new HttpError(400, "That PIN is not correct.", "invalid_pin");
}

function requireEvidenceForHighRisk(exchange: ExchangeDoc, count: number) {
  if (exchange.riskTier === "HIGH" && count < 2) {
    throw new HttpError(400, "Add at least two condition photos for this higher-risk item.", "evidence_required");
  }
}

export const PATCH = api(async (request, context) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "exchange-action", { windowMs: 60_000, max: 40, userId: session.user.id });
  const requestId = await idFrom(context);
  const input = exchangeActionSchema.parse(await readJson(request));
  const initial = await currentPair(requestId, session.user.id);
  let issuedPin: string | undefined;

  if (input.action === "confirm_pickup_condition") {
    if (initial.role !== "borrower")
      throw new HttpError(403, "Only the borrower can confirm pickup condition.", "forbidden");
    if (initial.request.status !== "ready_for_pickup")
      throw new HttpError(409, "This handover is not ready for condition confirmation.", "invalid_transition");
    if (!input.condition) throw new HttpError(400, "Confirm the item condition first.", "condition_required");
    const evidence = evidenceImages(session.user.id, input.evidence);
    requireEvidenceForHighRisk(initial.exchange, evidence.length || initial.exchange.pickupEvidence.length);
    const now = new Date();
    const { pin, challenge } = createPinChallenge(initial.request.borrowerId, now);
    issuedPin = pin;
    const alreadyConfirmed = Boolean(initial.exchange.pickupCondition);
    const set: Record<string, unknown> = {
      "handover.challenge": challenge,
      "handover.conditionConfirmedAt": initial.exchange.handover?.conditionConfirmedAt ?? now,
      updatedAt: now,
    };
    if (!alreadyConfirmed) {
      set.pickupCondition = { ...input.condition, confirmedBy: session.user.id, confirmedAt: now };
      set.pickupEvidence = evidence;
    }
    const updated = await collections.exchanges.updateOne(
      { id: initial.exchange.id, pickupAt: null, "handover.verifiedAt": null },
      { $set: set },
    );
    if (updated.modifiedCount !== 1)
      throw new HttpError(409, "This handover has already changed.", "exchange_conflict");
    await audit({
      actorId: session.user.id,
      action: alreadyConfirmed ? "handover.pin_refreshed" : "handover.condition_confirmed",
      targetType: "exchange",
      targetId: initial.exchange.id,
      metadata: { requestId },
    });
  } else if (input.action === "verify_handover_pin") {
    if (initial.role !== "owner") throw new HttpError(403, "Only the lender can enter the handover PIN.", "forbidden");
    if (!input.pin) throw new HttpError(400, "Enter the six-digit handover PIN.", "pin_required");
    let failure: HttpError | null = null;
    const dbSession = mongoClient.startSession();
    try {
      await dbSession.withTransaction(async () => {
        failure = null;
        const freshRequest = await collections.requests.findOne(
          { id: requestId, status: "ready_for_pickup", ownerId: session.user.id },
          { session: dbSession },
        );
        const exchange = await collections.exchanges.findOne({ requestId, pickupAt: null }, { session: dbSession });
        if (!freshRequest || !exchange) throw new HttpError(409, "This handover has already changed.", "stale_request");
        const result = checkPin(exchange.handover?.challenge, input.pin!, new Date());
        if (result !== "valid") {
          if (result === "invalid") {
            await collections.exchanges.updateOne(
              { id: exchange.id, "handover.challenge.usedAt": null },
              { $inc: { "handover.challenge.attempts": 1 }, $set: { updatedAt: new Date() } },
              { session: dbSession },
            );
          }
          failure = pinFailure(result);
          return;
        }
        const now = new Date();
        const exchangeUpdate = await collections.exchanges.updateOne(
          { id: exchange.id, pickupAt: null, "handover.challenge.usedAt": null },
          {
            $set: {
              pickupAt: now,
              "handover.challenge.usedAt": now,
              "handover.verifiedAt": now,
              "handover.verifiedBy": session.user.id,
              "handover.method": "pin",
              updatedAt: now,
            },
          },
          { session: dbSession },
        );
        if (exchangeUpdate.modifiedCount !== 1)
          throw new HttpError(409, "The handover was already verified.", "exchange_conflict");
        const requestUpdate = await collections.requests.updateOne(
          { id: requestId, status: "ready_for_pickup" },
          { $set: { status: "borrowed", updatedAt: now } },
          { session: dbSession },
        );
        if (requestUpdate.modifiedCount !== 1)
          throw new HttpError(409, "This request has already changed.", "stale_request");
        await audit(
          {
            actorId: session.user.id,
            action: "handover.verified",
            targetType: "exchange",
            targetId: exchange.id,
            metadata: { requestId, method: "pin" },
          },
          { session: dbSession, strict: true },
        );
      });
    } finally {
      await dbSession.endSession();
    }
    if (failure) throw failure;
  } else if (input.action === "start_return") {
    if (initial.role !== "borrower") throw new HttpError(403, "Only the borrower can start a return.", "forbidden");
    if (!["borrowed", "return_pending"].includes(initial.request.status)) {
      throw new HttpError(409, "This item is not currently in a returnable state.", "invalid_transition");
    }
    if (!input.condition) throw new HttpError(400, "Confirm the return condition first.", "condition_required");
    const evidence = evidenceImages(session.user.id, input.evidence);
    requireEvidenceForHighRisk(initial.exchange, evidence.length || initial.exchange.returnEvidence.length);
    const now = new Date();
    const { pin, challenge } = createPinChallenge(initial.request.borrowerId, now);
    issuedPin = pin;
    const alreadyConfirmed = Boolean(initial.exchange.returnCondition);
    const confirmBy =
      initial.exchange.returnConfirmBy ?? new Date(now.getTime() + TRUST_CONFIG.returnConfirmationHours * 60 * 60_000);
    const dbSession = mongoClient.startSession();
    try {
      await dbSession.withTransaction(async () => {
        const requestUpdate = await collections.requests.updateOne(
          { id: requestId, status: { $in: ["borrowed", "return_pending"] }, borrowerId: session.user.id },
          { $set: { status: "return_pending", updatedAt: now } },
          { session: dbSession },
        );
        if (!requestUpdate.matchedCount) throw new HttpError(409, "This return has already changed.", "stale_request");
        const set: Record<string, unknown> = {
          returnStartedAt: initial.exchange.returnStartedAt ?? now,
          returnConfirmBy: confirmBy,
          "returnVerification.startedAt": initial.exchange.returnVerification?.startedAt ?? now,
          "returnVerification.startedBy": session.user.id,
          "returnVerification.conditionConfirmedAt": initial.exchange.returnVerification?.conditionConfirmedAt ?? now,
          "returnVerification.challenge": challenge,
          updatedAt: now,
        };
        if (!alreadyConfirmed) {
          set.returnCondition = { ...input.condition, confirmedBy: session.user.id, confirmedAt: now };
          set.returnEvidence = evidence;
        }
        const exchangeUpdate = await collections.exchanges.updateOne(
          { id: initial.exchange.id, completedAt: null },
          { $set: set },
          { session: dbSession },
        );
        if (exchangeUpdate.modifiedCount !== 1)
          throw new HttpError(409, "This return has already changed.", "exchange_conflict");
        await audit(
          {
            actorId: session.user.id,
            action: alreadyConfirmed ? "return.pin_refreshed" : "return.started",
            targetType: "exchange",
            targetId: initial.exchange.id,
            metadata: { requestId, confirmationHours: TRUST_CONFIG.returnConfirmationHours },
          },
          { session: dbSession, strict: true },
        );
      });
    } finally {
      await dbSession.endSession();
    }
  } else if (input.action === "verify_return_pin") {
    if (initial.role !== "owner")
      throw new HttpError(403, "Only the lender can confirm receipt with the return PIN.", "forbidden");
    if (!input.pin) throw new HttpError(400, "Enter the six-digit return PIN.", "pin_required");
    let failure: HttpError | null = null;
    const dbSession = mongoClient.startSession();
    try {
      await dbSession.withTransaction(async () => {
        failure = null;
        const freshRequest = await collections.requests.findOne(
          { id: requestId, status: "return_pending", ownerId: session.user.id },
          { session: dbSession },
        );
        const exchange = await collections.exchanges.findOne({ requestId, completedAt: null }, { session: dbSession });
        if (!freshRequest || !exchange) throw new HttpError(409, "This return has already changed.", "stale_request");
        const result = checkPin(exchange.returnVerification?.challenge, input.pin!, new Date());
        if (result !== "valid") {
          if (result === "invalid") {
            await collections.exchanges.updateOne(
              { id: exchange.id, "returnVerification.challenge.usedAt": null },
              { $inc: { "returnVerification.challenge.attempts": 1 }, $set: { updatedAt: new Date() } },
              { session: dbSession },
            );
          }
          failure = pinFailure(result);
          return;
        }
        const now = new Date();
        const updated = await collections.exchanges.updateOne(
          { id: exchange.id, completedAt: null, "returnVerification.challenge.usedAt": null },
          {
            $set: {
              returnedAt: now,
              "returnVerification.challenge.usedAt": now,
              "returnVerification.verifiedAt": now,
              "returnVerification.verifiedBy": session.user.id,
              "returnVerification.method": "pin",
              updatedAt: now,
            },
          },
          { session: dbSession },
        );
        if (updated.modifiedCount !== 1)
          throw new HttpError(409, "The return was already verified.", "exchange_conflict");
        await completeExchangeRecords(requestId, dbSession, { actorId: session.user.id, method: "pin", now });
      });
    } finally {
      await dbSession.endSession();
    }
    if (failure) throw failure;
  } else {
    const action = input.action;
    const map = {
      confirm_deposit_given: {
        role: "borrower",
        field: "depositRecord.borrowerGivenAt",
        event: "deposit.given_confirmed",
      },
      confirm_deposit_received: {
        role: "owner",
        field: "depositRecord.lenderReceivedAt",
        event: "deposit.received_confirmed",
      },
      confirm_deposit_returned: {
        role: "owner",
        field: "depositRecord.lenderReturnedAt",
        event: "deposit.returned_confirmed",
      },
      confirm_deposit_received_back: {
        role: "borrower",
        field: "depositRecord.borrowerReceivedAt",
        event: "deposit.received_back_confirmed",
      },
    } as const;
    if (!(action in map)) throw new HttpError(400, "Unsupported exchange action.", "invalid_action");
    const config = map[action as keyof typeof map];
    if (initial.role !== config.role)
      throw new HttpError(403, "Only the correct participant can make this confirmation.", "forbidden");
    const allowed =
      action === "confirm_deposit_given" || action === "confirm_deposit_received"
        ? ["accepted", "ready_for_pickup", "borrowed", "return_pending"]
        : ["return_pending", "completed"];
    if (!new Set<string>(allowed).has(initial.request.status)) {
      throw new HttpError(409, "This deposit confirmation is not available yet.", "invalid_transition");
    }
    const now = new Date();
    const updated = await collections.exchanges.updateOne(
      { id: initial.exchange.id, [config.field]: null },
      { $set: { [config.field]: now, updatedAt: now } },
    );
    if (updated.modifiedCount !== 1)
      throw new HttpError(409, "This confirmation was already recorded.", "already_confirmed");
    await audit({
      actorId: session.user.id,
      action: config.event,
      targetType: "exchange",
      targetId: initial.exchange.id,
      metadata: { requestId },
    });
  }

  return ok({ request: await responseRequest(requestId), ...(issuedPin ? { pin: issuedPin } : {}) });
});
