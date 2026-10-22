import { ObjectId, type Filter } from "mongodb";
import { TRUST_CONFIG } from "@/lib/trust-config";
import { api, created, HttpError, ok, readJson } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { collections, type ReviewDoc } from "@/lib/server/models";
import { mongoClient } from "@/lib/server/db";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { reviewToClient } from "@/lib/server/serializers";
import { requireVerifiedSession } from "@/lib/server/session";
import { publicDisplayName } from "@/lib/server/trust-profile";
import { publishedReviewFilter, publishDueReviews, refreshLegacyRating } from "@/lib/server/reviews";
import { authUserIdSchema, reviewCreateSchema } from "@/lib/server/validation";

export const runtime = "nodejs";
type ReviewCursor = { createdAt: string; id: string };

function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ createdAt: createdAt.toISOString(), id } satisfies ReviewCursor)).toString(
    "base64url",
  );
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
  await publishDueReviews();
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

  const parts: Filter<ReviewDoc>[] = [{ recipientId: subjectId }, publishedReviewFilter()];
  if (cursor) {
    const cursorDate = new Date(cursor.createdAt);
    parts.push({ $or: [{ createdAt: { $lt: cursorDate } }, { createdAt: cursorDate, id: { $lt: cursor.id } }] });
  }
  const docs = await collections.reviews
    .find({ $and: parts })
    .sort({ createdAt: -1, id: -1 })
    .limit(limit + 1)
    .toArray();
  const hasMore = docs.length > limit;
  const page = hasMore ? docs.slice(0, limit) : docs;
  const [authors, exchanges] = await Promise.all([
    collections.authUsers
      .find({ id: { $in: [...new Set(page.map((doc) => doc.authorId))] } }, { projection: { id: 1, name: 1 } })
      .toArray(),
    collections.exchanges.find({ id: { $in: [...new Set(page.map((doc) => doc.exchangeId))] } }).toArray(),
  ]);
  const names = new Map(authors.map((author) => [author.id, publicDisplayName(author.name)]));
  const exchangeMap = new Map(exchanges.map((exchange) => [exchange.id, exchange]));
  return ok({
    items: page.map((doc) => {
      const exchange = exchangeMap.get(doc.exchangeId);
      const role = exchange?.ownerId === doc.recipientId ? "Lender" : "Borrower";
      return reviewToClient(doc, names.get(doc.authorId) ?? "BorrowHere member", role);
    }),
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
  const role: "Lender" | "Borrower" = exchange.ownerId === recipientId ? "Lender" : "Borrower";
  const now = new Date();
  const revealAfter = new Date(now.getTime() + TRUST_CONFIG.reviewRevealAfterDays * 24 * 60 * 60_000);
  const doc: ReviewDoc = {
    _id: new ObjectId(),
    id: crypto.randomUUID(),
    authorId: session.user.id,
    recipientId,
    exchangeId: exchange.id,
    role,
    rating: input.rating,
    comment: input.comment,
    publishedAt: null,
    revealAfter,
    createdAt: now,
    updatedAt: now,
  };

  let publishedTogether = false;
  const dbSession = mongoClient.startSession();
  try {
    await dbSession.withTransaction(async () => {
      try {
        await collections.reviews.insertOne(doc, { session: dbSession });
      } catch (error) {
        if ((error as { code?: number }).code === 11000) {
          throw new HttpError(409, "You already reviewed this exchange.", "duplicate_review");
        }
        throw error;
      }
      const counterpart = await collections.reviews.findOne(
        { exchangeId: exchange.id, authorId: recipientId },
        { session: dbSession },
      );
      if (counterpart) {
        const result = await collections.reviews.updateMany(
          { exchangeId: exchange.id, publishedAt: null },
          { $set: { publishedAt: now, updatedAt: now } },
          { session: dbSession },
        );
        publishedTogether = result.modifiedCount > 0;
      }
      await audit(
        {
          actorId: session.user.id,
          action: "review.submitted",
          targetType: "review",
          targetId: doc.id,
          metadata: { exchangeId: exchange.id },
        },
        { session: dbSession, strict: true },
      );
      if (publishedTogether) {
        // Keep transaction operations sequential; a MongoDB session cannot run parallel work.
        await audit(
          {
            actorId: null,
            action: "review.published",
            targetType: "exchange",
            targetId: exchange.id,
            metadata: { reason: "both_submitted" },
          },
          { session: dbSession, strict: true },
        );
        await refreshLegacyRating(exchange.ownerId, dbSession);
        await refreshLegacyRating(exchange.borrowerId, dbSession);
      }
    });
  } finally {
    await dbSession.endSession();
  }

  if (publishedTogether) doc.publishedAt = now;
  const author = await collections.authUsers.findOne({ id: session.user.id }, { projection: { name: 1 } });
  return created({
    review: reviewToClient(doc, publicDisplayName(author?.name ?? "BorrowHere member"), role),
    message: publishedTogether
      ? "Both reviews are now visible."
      : `Review saved privately. It will appear when the other person reviews, or after ${TRUST_CONFIG.reviewRevealAfterDays} days.`,
  });
});
