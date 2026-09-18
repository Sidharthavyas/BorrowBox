"use client";

import { apiRequest } from "@/lib/api/client";
import { LISTABLE_CATEGORIES } from "@/lib/data/categories";
import { mergePlaces, type PlaceOption } from "@/lib/data/places";

export interface CatalogCategory {
  id: string;
  label: string;
}

export interface MarketplaceCatalog {
  categories: CatalogCategory[];
  places: PlaceOption[];
}

export const DEFAULT_CATALOG: MarketplaceCatalog = {
  categories: LISTABLE_CATEGORIES.map(({ id, label }) => ({ id, label })),
  places: mergePlaces(),
};

export async function loadMarketplaceCatalog(signal?: AbortSignal): Promise<MarketplaceCatalog> {
  return apiRequest<MarketplaceCatalog>("/api/catalog", { cache: "no-store", signal });
}
