import { ObjectId, type Document } from "mongodb";
import { AREAS, cityForArea, coordsFor, distanceBetween } from "@/lib/data/places";
import { api, created, HttpError, ok, readJson } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { deliveryUrl, ownsAsset } from "@/lib/server/cloudinary";
import { collections, type ListingDoc } from "@/lib/server/models";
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

  const pipeline: Document[] = [{ $match: filter }];
  if (parsed.rating !== "any") {
    pipeline.push(
      { $lookup: { from: "profiles", localField: "ownerId", foreignField: "_id", as: "ownerProfile" } },
      { $unwind: "$ownerProfile" },
      { $match: { "ownerProfile.rating": { $gte: Number(parsed.rating) } } },
    );
  }
  pipeline.push({ $sort: { createdAt: -1, id: -1 } }, { $limit: parsed.limit + 1 });

  const docs = (await collections.listings.aggregate<ListingDoc>(pipeline, { maxTimeMS: 3_000 }).toArray()) as ListingDoc[];
  const hasMore = docs.length > parsed.limit;
  const page = hasMore ? docs.slice(0, parsed.limit) : docs;
  const users = await publicUsers([...new Set(page.map((item) => item.ownerId))]);
  const items = page.map((doc) => listingToClient(doc, distanceBetween(viewerPlace, doc.area)));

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
  if (!AREAS.includes(input.area)) throw new HttpError(400, "Choose a supported pickup area.", "invalid_area");
  if (input.images.some((image) => !ownsAsset(session.user.id, image.publicId))) {
    throw new HttpError(403, "One or more images do not belong to your account.", "invalid_image_owner");
  }

  const now = new Date();
  const coords = coordsFor(input.area);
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
    city: cityForArea(input.area),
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

  await collections.listings.insertOne(doc);
  await audit({ actorId: session.user.id, action: "listing.created", targetType: "listing", targetId: doc.id });
  return created({ listing: listingToClient(doc, 0) });
});
