import { MongoServerError, ObjectId, type Document } from "mongodb";
import { coordsFor, distanceBetween } from "@/lib/data/places";
import { api, created, HttpError, ok, readJson } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { deliveryUrl, ownsAsset } from "@/lib/server/cloudinary";
import { collections, type ListingDoc } from "@/lib/server/models";
import { listingSlugCandidate } from "@/lib/server/listings";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { listingToClient, publicUserToClient } from "@/lib/server/serializers";
import { getSession, requireVerifiedSession } from "@/lib/server/session";
import { listingCreateSchema, searchSchema } from "@/lib/server/validation";

export const runtime = "nodejs";

type Cursor = { createdAt: string; id: string };

function encodeCursor(doc: ListingDoc): string {
  return Buffer.from(JSON.stringify({ createdAt: doc.createdAt.toISOString(), id: doc.id } satisfies Cursor)).toString("base64url");
}

function decodeCursor(raw?: string): Cursor | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Cursor;
    if (!value.createdAt || !value.id || Number.isNaN(Date.parse(value.createdAt))) return null;
    return value;
  } catch {
    return null;
  }
}

function priceQuery(value: string): Document | undefined {
  if (value === "free") return { $eq: 0 };
  if (value === "u50") return { $lt: 50 };
  if (value === "50to200") return { $gte: 50, $lte: 200 };
  if (value === "200p") return { $gt: 200 };
}

async function publicUsers(ids: string[]) {
  if (!ids.length) return {};
  const [users, profiles] = await Promise.all([
    collections.authUsers.find({ id: { $in: ids } }).toArray(),
    collections.profiles.find({ _id: { $in: ids } }).toArray(),
  ]);
  const profileMap = new Map(profiles.map((profile) => [profile._id, profile]));
  return Object.fromEntries(
    users.flatMap((user) => {
      const profile = profileMap.get(user.id);
      return profile ? [[user.id, publicUserToClient(user, profile)]] : [];
    }),
  );
}

export const GET = api(async (request) => {
  await enforceRateLimit(request, "listings-search", { windowMs: 60_000, max: 90 });
  const url = new URL(request.url);
  const parsed = searchSchema.parse(Object.fromEntries(url.searchParams.entries()));
  const session = await getSession(request);
  const filter: Document = { status: "active" };

  if (session?.user.id) filter.ownerId = { $ne: session.user.id };
  if (parsed.cat !== "all") filter.category = parsed.cat;
  if (parsed.city !== "any") filter.city = parsed.city;
  if (parsed.area !== "any") filter.area = parsed.area;
  if (parsed.condition !== "any") filter.condition = parsed.condition;
  if (parsed.avail !== "any") {
    filter.availability = parsed.avail === "week" ? { $in: ["now", "week"] } : parsed.avail;
  }
  const price = priceQuery(parsed.price);
  if (price) filter.pricePerDay = price;
  if (parsed.q) filter.$text = { $search: parsed.q };

  const viewerPlace = parsed.location || "Mumbai";
  if (parsed.dist !== "any") {
    const coords = coordsFor(viewerPlace);
    if (!coords) return ok({ items: [], users: {}, nextCursor: null });
    filter.location = {
      $geoWithin: {
        $centerSphere: [[coords[1], coords[0]], Number(parsed.dist) / 6378.1],
      },
    };
  }

  const cursor = decodeCursor(parsed.cursor);
  if (parsed.cursor && !cursor) throw new HttpError(400, "Invalid pagination cursor.", "invalid_cursor");
  if (cursor) {
    const cursorDate = new Date(cursor.createdAt);
    filter.$and = [
      ...(Array.isArray(filter.$and) ? filter.$and : []),
      { $or: [{ createdAt: { $lt: cursorDate } }, { createdAt: cursorDate, id: { $lt: cursor.id } }] },
    ];
  }

  let docs: ListingDoc[];
  if (parsed.rating === "any") {
    // The common path avoids aggregation so MongoDB can use the filter/sort indexes directly.
    docs = await collections.listings
      .find(filter)
      .sort({ createdAt: -1, id: -1 })
      .limit(parsed.limit + 1)
      .maxTimeMS(3_000)
      .toArray();
  } else {
    const pipeline: Document[] = [
      { $match: filter },
      { $lookup: { from: "profiles", localField: "ownerId", foreignField: "_id", as: "ownerProfile" } },
      { $unwind: "$ownerProfile" },
      { $match: { "ownerProfile.rating": { $gte: Number(parsed.rating) } } },
      { $sort: { createdAt: -1, id: -1 } },
      { $limit: parsed.limit + 1 },
    ];
    docs = (await collections.listings.aggregate<ListingDoc>(pipeline, { maxTimeMS: 3_000 }).toArray()) as ListingDoc[];
  }
  const hasMore = docs.length > parsed.limit;
  const page = hasMore ? docs.slice(0, parsed.limit) : docs;
  const users = await publicUsers([...new Set(page.map((item) => item.ownerId))]);
  const items = page.map((doc) =>
    listingToClient(doc, distanceBetween(viewerPlace, doc.area) ?? distanceBetween(viewerPlace, doc.city)),
  );

  return ok({
    items,
    users,
    nextCursor: hasMore && page.length ? encodeCursor(page[page.length - 1]) : null,
  });
});

export const POST = api(async (request) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "listing-create", { windowMs: 60 * 60_000, max: 12, userId: session.user.id });
  const input = listingCreateSchema.parse(await readJson(request));
  if (input.images.some((image) => !ownsAsset(session.user.id, image.publicId))) {
    throw new HttpError(403, "One or more images do not belong to your account.", "invalid_image_owner");
  }

  const now = new Date();
  const coords = coordsFor(input.area) ?? coordsFor(input.city);
  const doc: ListingDoc = {
    _id: new ObjectId(),
    id: crypto.randomUUID(),
    ownerId: session.user.id,
    name: input.name,
    category: input.category,
    art: input.art,
    images: input.images.map((image) => ({
      src: deliveryUrl(image.publicId),
      publicId: image.publicId,
      width: image.width,
      height: image.height,
    })),
    pricePerDay: input.pricePerDay,
    deposit: input.deposit,
    condition: input.condition,
    area: input.area,
    city: input.city,
    ...(coords ? { location: { type: "Point" as const, coordinates: [coords[1], coords[0]] as [number, number] } } : {}),
    description: input.description,
    tags: [...new Set(input.tags.map((tag) => tag.trim()).filter(Boolean))],
    availability: input.availability,
    availabilityLabel: input.availabilityLabel,
    status: "active",
    bookingVersion: 0,
    createdAt: now,
    updatedAt: now,
  };

  let inserted = false;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    doc.slug = listingSlugCandidate(input.name, attempt);
    try {
      await collections.listings.insertOne(doc);
      inserted = true;
      break;
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000 && error.message.includes("listing_slug_unique")) continue;
      throw error;
    }
  }
  if (!inserted) throw new HttpError(409, "A share link could not be created for this item. Try a more specific name.", "slug_conflict");
  await audit({ actorId: session.user.id, action: "listing.created", targetType: "listing", targetId: doc.id });
  return created({ listing: listingToClient(doc, 0) });
});
