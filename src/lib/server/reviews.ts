import "server-only";
import type { ClientSession, Filter } from "mongodb";
import { TRUST_CONFIG } from "@/lib/trust-config";
import { audit } from "./audit";
import { collections, type ReviewDoc } from "./models";

export function publishedReviewFilter(now = new Date()): Filter<ReviewDoc> {
  void now;
  return {
    $or: [{ publishedAt: { $ne: null } }, { publishedAt: { $exists: false }, revealAfter: { $exists: false } }],
  };
}

export function reviewIsPublished(doc: ReviewDoc): boolean {
  return Boolean(doc.publishedAt) || (doc.publishedAt === undefined && doc.revealAfter === undefined);
}

export async function refreshLegacyRating(recipientId: string, session?: ClientSession): Promise<void> {
  const [summary] = await collections.reviews
    .aggregate<{ _id: string; average: number; count: number }>(
      [
        { $match: { recipientId, ...publishedReviewFilter() } },
        { $group: { _id: "$recipientId", average: { $avg: "$rating" }, count: { $sum: 1 } } },
      ],
      session ? { session } : undefined,
    )
    .toArray();
  await collections.profiles.updateOne(
    { _id: recipientId },
    {
      $set: {
        rating: summary ? Math.round(summary.average * 10) / 10 : null,
        ratingCount: summary?.count ?? 0,
        updatedAt: new Date(),
      },
    },
    session ? { session } : undefined,
  );
}

export async function publishDueReviews(now = new Date(), limit = 200): Promise<number> {
  const due = await collections.reviews
    .find({ publishedAt: null, revealAfter: { $lte: now } })
    .sort({ revealAfter: 1 })
    .limit(limit)
    .toArray();
  let published = 0;
  const recipients = new Set<string>();
  for (const review of due) {
    const result = await collections.reviews.updateOne(
      { id: review.id, publishedAt: null, revealAfter: { $lte: now } },
      { $set: { publishedAt: now, updatedAt: now } },
    );
    if (!result.modifiedCount) continue;
    published += 1;
    recipients.add(review.recipientId);
    await audit({
      actorId: null,
      action: "review.published",
      targetType: "review",
      targetId: review.id,
      metadata: { reason: "reveal_timeout", days: TRUST_CONFIG.reviewRevealAfterDays },
    });
  }
  await Promise.all([...recipients].map((id) => refreshLegacyRating(id)));
  return published;
}
