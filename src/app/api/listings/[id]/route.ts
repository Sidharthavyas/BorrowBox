import { AREAS, cityForArea, coordsFor, distanceBetween } from "@/lib/data/places";
import { api, HttpError, noContent, ok, readJson } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { deliveryUrl, destroyImage, ownsAsset } from "@/lib/server/cloudinary";
import { collections } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { listingToClient, publicUserToClient } from "@/lib/server/serializers";
import { getSession, requireVerifiedSession } from "@/lib/server/session";
import { listingPatchSchema, publicIdSchema } from "@/lib/server/validation";

export const runtime = "nodejs";

async function routeId(context: unknown): Promise<string> {
  const params = await (context as { params: Promise<{ id: string }> }).params;
  return publicIdSchema.parse(params.id);
}

export const GET = api(async (request, context) => {
  await enforceRateLimit(request, "listing-read", { windowMs: 60_000, max: 180 });
  const id = await routeId(context);
  const session = await getSession(request);
  const listing = await collections.listings.findOne({ id, status: { $ne: "deleted" } });
  if (!listing || (listing.status !== "active" && listing.ownerId !== session?.user.id)) {
    throw new HttpError(404, "This listing is no longer available.", "not_found");
  }

  const [owner, profile] = await Promise.all([
    collections.authUsers.findOne({ id: listing.ownerId }),
    collections.profiles.findOne({ _id: listing.ownerId }),
  ]);
  const place = new URL(request.url).searchParams.get("location") || "Mumbai";
  return ok({
    listing: listingToClient(listing, distanceBetween(place, listing.area)),
    owner: owner && profile ? publicUserToClient(owner, profile) : null,
  });
});

export const PATCH = api(async (request, context) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "listing-update", { windowMs: 60_000, max: 30, userId: session.user.id });
  const id = await routeId(context);
  const current = await collections.listings.findOne({ id, status: { $ne: "deleted" } });
  if (!current) throw new HttpError(404, "Listing not found.", "not_found");
  if (current.ownerId !== session.user.id) throw new HttpError(403, "You can only edit your own listing.", "forbidden");

  const input = listingPatchSchema.parse(await readJson(request));
  if (input.area && !AREAS.includes(input.area)) throw new HttpError(400, "Choose a supported pickup area.", "invalid_area");
  if (input.images?.some((image) => !ownsAsset(session.user.id, image.publicId))) {
    throw new HttpError(403, "One or more images do not belong to your account.", "invalid_image_owner");
  }

  const patch: Record<string, unknown> = { ...input, updatedAt: new Date() };
  if (input.images) {
    patch.images = input.images.map((image) => ({
      src: deliveryUrl(image.publicId),
      publicId: image.publicId,
      width: image.width,
      height: image.height,
    }));
  }
  if (input.area) {
    patch.city = cityForArea(input.area);
    const coords = coordsFor(input.area);
    patch.location = coords ? { type: "Point", coordinates: [coords[1], coords[0]] } : undefined;
  }

  await collections.listings.updateOne({ id, ownerId: session.user.id }, { $set: patch });
  const updated = await collections.listings.findOne({ id, ownerId: session.user.id });
  if (!updated) throw new Error("Listing update was not persisted.");

  if (input.images) {
    const kept = new Set(input.images.map((image) => image.publicId));
    const removed = current.images
      .map((image) => image.publicId)
      .filter((value): value is string => Boolean(value && !kept.has(value)));
    const referenced = removed.length
      ? await collections.requests
          .find({ "listingSnapshot.image.publicId": { $in: removed } }, { projection: { "listingSnapshot.image.publicId": 1 } })
          .toArray()
      : [];
    const retained = new Set(
      referenced.flatMap((request) =>
        request.listingSnapshot.image?.publicId ? [request.listingSnapshot.image.publicId] : [],
      ),
    );
    await Promise.allSettled(removed.filter((publicId) => !retained.has(publicId)).map((publicId) => destroyImage(publicId)));
  }

  await audit({ actorId: session.user.id, action: "listing.updated", targetType: "listing", targetId: id });
  return ok({ listing: listingToClient(updated, 0) });
});

export const DELETE = api(async (request, context) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "listing-delete", { windowMs: 60_000, max: 20, userId: session.user.id });
  const id = await routeId(context);
  const listing = await collections.listings.findOne({ id, status: { $ne: "deleted" } });
  if (!listing) throw new HttpError(404, "Listing not found.", "not_found");
  if (listing.ownerId !== session.user.id) throw new HttpError(403, "You can only delete your own listing.", "forbidden");

  const activeRequest = await collections.requests.findOne({
    listingId: id,
    status: { $in: ["accepted", "ready_for_pickup", "borrowed", "return_pending"] },
  });
  if (activeRequest) throw new HttpError(409, "Finish the active exchange before deleting this listing.", "active_exchange");

  const now = new Date();
  await collections.listings.updateOne({ id, ownerId: session.user.id }, { $set: { status: "deleted", updatedAt: now } });
  await Promise.all([
    collections.favorites.deleteMany({ listingId: id }),
    collections.requests.updateMany(
      { listingId: id, status: "pending" },
      { $set: { status: "declined", updatedAt: now } },
    ),
  ]);
  const historicalRequest = await collections.requests.findOne({ listingId: id });
  if (!historicalRequest) {
    await Promise.allSettled(
      listing.images.flatMap((image) => (image.publicId ? [destroyImage(image.publicId)] : [])),
    );
  }
  await audit({ actorId: session.user.id, action: "listing.deleted", targetType: "listing", targetId: id });
  return noContent();
});
