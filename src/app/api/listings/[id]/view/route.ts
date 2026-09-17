import { ObjectId } from "mongodb";
import { api, noContent } from "@/lib/server/http";
import { collections } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { getSession } from "@/lib/server/session";
import { publicIdSchema } from "@/lib/server/validation";

export const runtime = "nodejs";

export const POST = api(async (request, context) => {
  const session = await getSession(request);
  if (!session) return noContent();
  await enforceRateLimit(request, "listing-view", { windowMs: 60_000, max: 120, userId: session.user.id });
  const params = await (context as { params: Promise<{ id: string }> }).params;
  const listingId = publicIdSchema.parse(params.id);
  const listing = await collections.listings.findOne({ id: listingId, status: "active" }, { projection: { id: 1 } });
  if (!listing) return noContent();
  await collections.recentViews.updateOne(
    { userId: session.user.id, listingId },
    { $set: { viewedAt: new Date() }, $setOnInsert: { _id: new ObjectId(), userId: session.user.id, listingId } },
    { upsert: true },
  );
  return noContent();
});
