import { ObjectId } from "mongodb";
import { api, HttpError, noContent, ok } from "@/lib/server/http";
import { collections } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { requireSession } from "@/lib/server/session";
import { publicIdSchema } from "@/lib/server/validation";

export const runtime = "nodejs";

async function idFrom(context: unknown) {
  const params = await (context as { params: Promise<{ id: string }> }).params;
  return publicIdSchema.parse(params.id);
}

export const POST = api(async (request, context) => {
  const session = await requireSession(request);
  await enforceRateLimit(request, "favorite-write", { windowMs: 60_000, max: 120, userId: session.user.id });
  const listingId = await idFrom(context);
  const listing = await collections.listings.findOne(
    { id: listingId, status: "active" },
    { projection: { ownerId: 1 } },
  );
  if (!listing) throw new HttpError(404, "Listing not found.", "not_found");
  if (listing.ownerId === session.user.id)
    throw new HttpError(400, "You do not need to save your own listing.", "own_listing");
  await collections.favorites.updateOne(
    { userId: session.user.id, listingId },
    { $setOnInsert: { _id: new ObjectId(), userId: session.user.id, listingId, createdAt: new Date() } },
    { upsert: true },
  );
  return ok({ saved: true });
});

export const DELETE = api(async (request, context) => {
  const session = await requireSession(request);
  await enforceRateLimit(request, "favorite-write", { windowMs: 60_000, max: 120, userId: session.user.id });
  const listingId = await idFrom(context);
  await collections.favorites.deleteOne({ userId: session.user.id, listingId });
  return noContent();
});
