import { api, HttpError, ok } from "@/lib/server/http";
import { collections } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { listingToClient, publicUserToClient, reviewToClient } from "@/lib/server/serializers";
import { authUserIdSchema } from "@/lib/server/validation";

export const runtime = "nodejs";

export const GET = api(async (request, context) => {
  await enforceRateLimit(request, "public-profile-read", { windowMs: 60_000, max: 120 });
  const params = await (context as { params: Promise<{ id: string }> }).params;
  const id = authUserIdSchema.parse(params.id);
  const [user, profile] = await Promise.all([
    collections.authUsers.findOne({ id }),
    collections.profiles.findOne({ _id: id }),
  ]);
  if (!user || !profile) throw new HttpError(404, "Member not found.", "not_found");

  const [listings, reviewDocs] = await Promise.all([
    collections.listings.find({ ownerId: id, status: "active" }).sort({ createdAt: -1 }).limit(24).toArray(),
    collections.reviews.find({ recipientId: id }).sort({ createdAt: -1 }).limit(20).toArray(),
  ]);
  const authorIds = [...new Set(reviewDocs.map((review) => review.authorId))];
  const authors = await collections.authUsers.find({ id: { $in: authorIds } }, { projection: { id: 1, name: 1 } }).toArray();
  const names = new Map(authors.map((author) => [author.id, author.name]));

  return ok({
    user: publicUserToClient(user, profile),
    listings: listings.map((listing) => listingToClient(listing)),
    reviews: reviewDocs.map((review) => reviewToClient(review, names.get(review.authorId) ?? "BorrowBox member")),
  });
});
