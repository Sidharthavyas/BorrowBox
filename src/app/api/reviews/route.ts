import { ObjectId, type Filter } from "mongodb";
import { api, created, HttpError, ok, readJson } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { collections, type ReviewDoc } from "@/lib/server/models";
import { mongoClient } from "@/lib/server/db";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { reviewToClient } from "@/lib/server/serializers";
import { requireVerifiedSession } from "@/lib/server/session";
import { authUserIdSchema, reviewCreateSchema } from "@/lib/server/validation";

export const runtime = "nodejs";

type ReviewCursor = { createdAt: string; id: string };

function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ createdAt: createdAt.toISOString(), id } satisfies ReviewCursor)).toString("base64url");
}

function decodeCursor(raw: string | null): ReviewCursor | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as ReviewCursor;
    if (!value.createdAt || !value.id || Number.isNaN(Date.parse(value.createdAt))) return null;
    return value;
  } catch {
    return null;
  }
}

export const GET = api(async (request) => {
  await enforceRateLimit(request, "review-list", { windowMs: 60_000, max: 120 });
  const url = new URL(request.url);
  const subjectId = authUserIdSchema.parse(url.searchParams.get("subjectId"));
  const rawLimit = url.searchParams.get("limit");
  const limit = rawLimit === null ? 20 : Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new HttpError(400, "Review page size must be between 1 and 50.", "invalid_limit");
  }
  const rawCursor = url.searchParams.get("cursor");
  const cursor = decodeCursor(rawCursor);
  if (rawCursor && !cursor) throw new HttpError(400, "Invalid review cursor.", "invalid_cursor");

  const query: Filter<ReviewDoc> = { recipientId: subjectId };
  if (cursor) {
    const cursorDate = new Date(cursor.createdAt);
    query.$or = [{ createdAt: { $lt: cursorDate } }, { createdAt: cursorDate, id: { $lt: cursor.id } }];
  }

  const docs = await collections.reviews
    .find(query)
    .sort({ createdAt: -1, id: -1 })
    .limit(limit + 1)
    .toArray();
  const hasMore = docs.length > limit;
  const page = hasMore ? docs.slice(0, limit) : docs;
  const authorIds = [...new Set(page.map((doc) => doc.authorId))];
  const authors = await collections.authUsers.find({ id: { $in: authorIds } }, { projection: { id: 1, name: 1 } }).toArray();
  const names = new Map(authors.map((author) => [author.id, author.name]));
  return ok({
    items: page.map((doc) => reviewToClient(doc, names.get(doc.authorId) ?? "BorrowBox member")),
    nextCursor: hasMore && page.length ? encodeCursor(page[page.length - 1].createdAt, page[page.length - 1].id) : null,
  });
});

export const POST = api(async (request) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "review-create", { windowMs: 60 * 60_000, max: 12, userId: session.user.id });
  const input = reviewCreateSchema.parse(await readJson(request));
  const exchange = await collections.exchanges.findOne({ requestId: input.requestId, completedAt: { $ne: null } });
  if (!exchange) throw new HttpError(404, "Completed exchange not found.", "not_found");
  if (exchange.ownerId !== session.user.id && exchange.borrowerId !== session.user.id) {
    throw new HttpError(403, "You can only review people you completed an exchange with.", "forbidden");
  }
  const recipientId = exchange.ownerId === session.user.id ? exchange.borrowerId : exchange.ownerId;
  const role = exchange.ownerId === session.user.id ? "Lender" : "Borrower";
  const now = new Date();
  const doc = {
    _id: new ObjectId(),
    id: crypto.randomUUID(),
    authorId: session.user.id,
    recipientId,
    exchangeId: exchange.id,
    role: role as "Lender" | "Borrower",
    rating: input.rating,
    comment: input.comment,
    createdAt: now,
    updatedAt: now,
  };

  const dbSession = mongoClient.startSession();
  try {
    await dbSession.withTransaction(async () => {
      try {
        await collections.reviews.insertOne(doc, { session: dbSession });
      } catch (error) {
        const code = (error as { code?: number }).code;
        if (code === 11000) throw new HttpError(409, "You already reviewed this exchange.", "duplicate_review");
        throw error;
      }

      const [summary] = await collections.reviews
        .aggregate<{ _id: string; average: number; count: number }>(
          [
            { $match: { recipientId } },
            { $group: { _id: "$recipientId", average: { $avg: "$rating" }, count: { $sum: 1 } } },
          ],
          { session: dbSession },
        )
        .toArray();
      if (!summary) throw new Error("Review reputation summary could not be calculated.");
      await collections.profiles.updateOne(
        { _id: recipientId },
        { $set: { rating: Math.round(summary.average * 10) / 10, ratingCount: summary.count, updatedAt: now } },
        { session: dbSession },
      );
    });
  } finally {
    await dbSession.endSession();
  }

  const author = await collections.authUsers.findOne({ id: session.user.id }, { projection: { name: 1 } });
  await audit({ actorId: session.user.id, action: "review.created", targetType: "exchange", targetId: exchange.id });
  return created({ review: reviewToClient(doc, author?.name ?? "BorrowBox member") });
});
