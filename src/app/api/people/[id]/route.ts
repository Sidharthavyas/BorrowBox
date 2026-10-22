import { api, HttpError, ok } from "@/lib/server/http";
import { collections } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { listingToClient, reviewToClient } from "@/lib/server/serializers";
import { getSession } from "@/lib/server/session";
import { loadPublicUser, publicDisplayName } from "@/lib/server/trust-profile";
import { publishedReviewFilter, publishDueReviews } from "@/lib/server/reviews";
import { authUserIdSchema } from "@/lib/server/validation";

export const runtime = "nodejs";

export const GET = api(async (request, context) => {
  await enforceRateLimit(request, "public-profile-read", { windowMs: 60_000, max: 120 });
  await publishDueReviews();
  const params = await (context as { params: Promise<{ id: string }> }).params;
  const id = authUserIdSchema.parse(params.id);
  const [user, session] = await Promise.all([loadPublicUser(id), getSession(request)]);
  if (!user) throw new HttpError(404, "Member not found.", "not_found");

  const [listings, reviewDocs] = await Promise.all([
    collections.listings.find({ ownerId: id, status: "active" }).sort({ createdAt: -1 }).limit(24).toArray(),
    collections.reviews
      .find({ recipientId: id, ...publishedReviewFilter() })
      .sort({ createdAt: -1 })
      .limit(20)
      .toArray(),
  ]);
  const [authors, exchanges] = await Promise.all([
    collections.authUsers
      .find(
        { id: { $in: [...new Set(reviewDocs.map((review) => review.authorId))] } },
        { projection: { id: 1, name: 1 } },
      )
      .toArray(),
    collections.exchanges.find({ id: { $in: [...new Set(reviewDocs.map((review) => review.exchangeId))] } }).toArray(),
  ]);
  const names = new Map(authors.map((author) => [author.id, publicDisplayName(author.name)]));
  const exchangeMap = new Map(exchanges.map((exchange) => [exchange.id, exchange]));

  let blockedByViewer = false;
  let blockingViewer = false;
  if (session && session.user.id !== id) {
    const [mine, theirs] = await Promise.all([
      collections.blocks.findOne({ blockerId: session.user.id, blockedId: id }, { projection: { id: 1 } }),
      collections.blocks.findOne({ blockerId: id, blockedId: session.user.id }, { projection: { id: 1 } }),
    ]);
    blockedByViewer = Boolean(mine);
    blockingViewer = Boolean(theirs);
  }

  return ok({
    user,
    listings: listings.map((listing) => listingToClient(listing)),
    reviews: reviewDocs.map((review) => {
      const exchange = exchangeMap.get(review.exchangeId);
      const role = exchange?.ownerId === review.recipientId ? "Lender" : "Borrower";
      return reviewToClient(review, names.get(review.authorId) ?? "BorrowHere member", role);
    }),
    blockedByViewer,
    blockingViewer,
    interactionUnavailable: blockedByViewer || blockingViewer,
  });
});
