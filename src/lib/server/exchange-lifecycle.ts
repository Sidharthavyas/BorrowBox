import "server-only";
import type { ClientSession } from "mongodb";
import { ACTIVE_DISPUTE_STATUSES } from "@/lib/trust-config";
import { audit } from "./audit";
import { mongoClient } from "./db";
import { HttpError } from "./http";
import { collections } from "./models";

export async function hasActiveDispute(exchangeId: string, session?: ClientSession): Promise<boolean> {
  const dispute = await collections.disputes.findOne(
    { exchangeId, status: { $in: [...ACTIVE_DISPUTE_STATUSES] } },
    { ...(session ? { session } : {}), projection: { id: 1 } },
  );
  return Boolean(dispute);
}

export async function completeExchangeRecords(
  requestId: string,
  session: ClientSession,
  options: { actorId: string | null; method: "pin" | "timeout"; now?: Date },
): Promise<void> {
  const now = options.now ?? new Date();
  const request = await collections.requests.findOne({ id: requestId, status: "return_pending" }, { session });
  if (!request) throw new HttpError(409, "This return has already changed.", "stale_request");
  const exchange = await collections.exchanges.findOne({ requestId, completedAt: null }, { session });
  if (!exchange) throw new HttpError(409, "This exchange is already complete.", "exchange_conflict");
  if (await hasActiveDispute(exchange.id, session)) {
    throw new HttpError(409, "This return cannot complete while a dispute is open.", "open_dispute");
  }

  const exchangeUpdate = await collections.exchanges.updateOne(
    { id: exchange.id, completedAt: null },
    {
      $set: {
        returnedAt: exchange.returnedAt ?? now,
        completedAt: now,
        completionMethod: options.method,
        updatedAt: now,
      },
    },
    { session },
  );
  if (exchangeUpdate.modifiedCount !== 1) {
    throw new HttpError(409, "This exchange is already complete.", "exchange_conflict");
  }

  const requestUpdate = await collections.requests.updateOne(
    { id: request.id, status: "return_pending" },
    { $set: { status: "completed", updatedAt: now } },
    { session },
  );
  if (requestUpdate.modifiedCount !== 1) {
    throw new HttpError(409, "This return has already changed.", "stale_request");
  }

  // MongoDB does not support parallel operations on the same transaction session.
  await collections.profiles.updateOne(
    { _id: request.ownerId },
    { $inc: { exchanges: 1, lent: 1 }, $set: { updatedAt: now } },
    { session },
  );
  await collections.profiles.updateOne(
    { _id: request.borrowerId },
    { $inc: { exchanges: 1, borrowed: 1 }, $set: { updatedAt: now } },
    { session },
  );

  await audit(
    {
      actorId: options.actorId,
      action: options.method === "timeout" ? "exchange.auto_completed" : "return.verified",
      targetType: "exchange",
      targetId: exchange.id,
      metadata: { requestId, method: options.method },
    },
    { session, strict: true },
  );
}

export async function completeExchangeByTimeout(requestId: string, now = new Date()): Promise<boolean> {
  const session = mongoClient.startSession();
  try {
    return await session.withTransaction(async () => {
      const exchange = await collections.exchanges.findOne(
        { requestId, completedAt: null, returnConfirmBy: { $lte: now } },
        { session },
      );
      if (!exchange) return false;
      await completeExchangeRecords(requestId, session, { actorId: null, method: "timeout", now });
      return true;
    });
  } finally {
    await session.endSession();
  }
}
