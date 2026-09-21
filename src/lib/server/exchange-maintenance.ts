import "server-only";
import { todayInTimeZone } from "@/lib/dates";
import { audit } from "./audit";
import { HttpError } from "./http";
import { completeExchangeByTimeout } from "./exchange-lifecycle";
import { collections } from "./models";
import { publishDueReviews } from "./reviews";

export async function markOverdueExchanges(now = new Date(), limit = 200): Promise<number> {
  const today = todayInTimeZone("Asia/Kolkata");
  const requests = await collections.requests
    .find({ status: "borrowed", endDate: { $lt: today } })
    .sort({ endDate: 1 })
    .limit(limit)
    .toArray();
  let marked = 0;
  for (const request of requests) {
    const result = await collections.exchanges.updateOne(
      { requestId: request.id, returnedAt: null, completedAt: null, overdueAt: null },
      { $set: { overdueAt: now, updatedAt: now } },
    );
    if (!result.modifiedCount) continue;
    marked += 1;
    const exchange = await collections.exchanges.findOne({ requestId: request.id }, { projection: { id: 1 } });
    await audit({
      actorId: null,
      action: "exchange.overdue_marked",
      targetType: "exchange",
      targetId: exchange?.id,
      metadata: { requestId: request.id },
    });
  }
  return marked;
}

export async function autoCompleteDueReturns(now = new Date(), limit = 100): Promise<number> {
  const due = await collections.exchanges
    .find({ completedAt: null, returnConfirmBy: { $lte: now } })
    .sort({ returnConfirmBy: 1 })
    .limit(limit)
    .toArray();
  let completed = 0;
  for (const exchange of due) {
    try {
      if (await completeExchangeByTimeout(exchange.requestId, now)) completed += 1;
    } catch (error) {
      if (error instanceof HttpError && ["open_dispute", "stale_request", "exchange_conflict"].includes(error.code)) {
        // A dispute or concurrent transition deliberately leaves the exchange untouched.
        continue;
      }
      throw error;
    }
  }
  return completed;
}

export async function runTrustMaintenance(now = new Date()) {
  const [overdueMarked, returnsCompleted, reviewsPublished] = await Promise.all([
    markOverdueExchanges(now),
    autoCompleteDueReturns(now),
    publishDueReviews(now),
  ]);
  return { overdueMarked, returnsCompleted, reviewsPublished };
}
