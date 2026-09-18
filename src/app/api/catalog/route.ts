import { categoryOptions } from "@/lib/data/categories";
import { mergePlaces, type PlaceOption } from "@/lib/data/places";
import { api, ok } from "@/lib/server/http";
import { collections } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

export const GET = api(async (request) => {
  await enforceRateLimit(request, "catalog-read", { windowMs: 60_000, max: 120 });

  const [categoryIds, listingPlaces, profilePlaces] = await Promise.all([
    collections.listings.distinct("category", { status: "active" }),
    collections.listings
      .aggregate<PlaceOption>([
        { $match: { status: "active", city: { $type: "string", $ne: "" }, area: { $type: "string", $ne: "" } } },
        { $group: { _id: { city: "$city", area: "$area" } } },
        { $project: { _id: 0, city: "$_id.city", area: "$_id.area" } },
      ])
      .toArray(),
    collections.profiles
      .aggregate<PlaceOption>([
        { $match: { city: { $type: "string", $ne: "" }, area: { $type: "string", $ne: "" } } },
        { $group: { _id: { city: "$city", area: "$area" } } },
        { $project: { _id: 0, city: "$_id.city", area: "$_id.area" } },
      ])
      .toArray(),
  ]);

  const response = ok({
    categories: categoryOptions(categoryIds).map(({ id, label }) => ({ id, label })),
    places: mergePlaces([...listingPlaces, ...profilePlaces]),
  });
  response.headers.set("cache-control", "public, s-maxage=60, stale-while-revalidate=300");
  return response;
});
