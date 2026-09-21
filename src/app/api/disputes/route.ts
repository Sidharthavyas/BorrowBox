import { ObjectId } from "mongodb";
import { ACTIVE_DISPUTE_STATUSES, TRUST_CONFIG } from "@/lib/trust-config";
import { api, created, HttpError, ok, readJson } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { evidenceImages } from "@/lib/server/evidence";
import { collections, type DisputeDoc } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { disputeToClient } from "@/lib/server/serializers";
import { requireVerifiedSession } from "@/lib/server/session";
import { disputeCreateSchema } from "@/lib/server/validation";

export const runtime = "nodejs";

export const GET = api(async (request) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "dispute-list", { windowMs: 60_000, max: 60, userId: session.user.id });
  const requestId = new URL(request.url).searchParams.get("requestId");
  const query = {
    $and: [
      { $or: [{ openedBy: session.user.id }, { otherParty: session.user.id }] },
      ...(requestId ? [{ requestId }] : []),
    ],
  };
  const docs = await collections.disputes.find(query).sort({ createdAt: -1 }).limit(50).toArray();
  return ok({ items: docs.map(disputeToClient) });
});

export const POST = api(async (request) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "dispute-create", { windowMs: 24 * 60 * 60_000, max: 6, userId: session.user.id });
  const input = disputeCreateSchema.parse(await readJson(request));
  const transaction = await collections.requests.findOne({ id: input.requestId });
  if (!transaction) throw new HttpError(404, "Exchange not found.", "not_found");
  if (transaction.ownerId !== session.user.id && transaction.borrowerId !== session.user.id) {
    throw new HttpError(403, "You cannot open a dispute for an unrelated exchange.", "forbidden");
  }
  if (!["accepted", "ready_for_pickup", "borrowed", "return_pending", "completed"].includes(transaction.status)) {
    throw new HttpError(409, "A dispute cannot be opened for this request state.", "invalid_transition");
  }
  const exchange = await collections.exchanges.findOne({ requestId: transaction.id });
  if (!exchange) throw new HttpError(409, "The exchange has not started.", "exchange_missing");
  const existing = await collections.disputes.findOne({
    exchangeId: exchange.id,
    status: { $in: [...ACTIVE_DISPUTE_STATUSES] },
  });
  if (existing) throw new HttpError(409, "An active dispute already exists for this exchange.", "duplicate_dispute");

  const now = new Date();
  const otherParty = transaction.ownerId === session.user.id ? transaction.borrowerId : transaction.ownerId;
  const doc: DisputeDoc = {
    _id: new ObjectId(),
    id: crypto.randomUUID(),
    exchangeId: exchange.id,
    requestId: transaction.id,
    openedBy: session.user.id,
    otherParty,
    type: input.type,
    description: input.description,
    requestedAmount: input.requestedAmount ?? null,
    evidence: evidenceImages(session.user.id, input.evidence),
    status: "awaiting_response",
    responseText: null,
    responseEvidence: [],
    respondedAt: null,
    responseDueAt: new Date(now.getTime() + TRUST_CONFIG.disputeResponseDays * 24 * 60 * 60_000),
    resolvedBy: null,
    resolution: null,
    resolutionReason: null,
    resolvedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await collections.disputes.insertOne(doc);
  await audit({
    actorId: session.user.id,
    action: "dispute.opened",
    targetType: "dispute",
    targetId: doc.id,
    metadata: { exchangeId: exchange.id },
  });
  return created({ dispute: disputeToClient(doc) });
});
