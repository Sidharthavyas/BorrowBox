import { isCategoryId } from "@/lib/data/categories";
import { CONDITIONS } from "@/lib/data/listings";

export interface SearchFilters {
  q: string;
  cat: string;
  city: string;
  area: string;
  condition: string;
  dist: string;
  price: string;
  rating: string;
  avail: string;
}

export const DEFAULT_FILTERS: SearchFilters = {
  q: "",
  cat: "all",
  city: "any",
  area: "any",
  condition: "any",
  dist: "any",
  price: "any",
  rating: "any",
  avail: "any",
};

type Option = { value: string; label: string };

export const DISTANCE_OPTIONS: Option[] = [
  { value: "any", label: "Any distance" },
  { value: "1", label: "Under 1 km" },
  { value: "3", label: "Under 3 km" },
  { value: "5", label: "Under 5 km" },
];

export const PRICE_OPTIONS: Option[] = [
  { value: "any", label: "Any price" },
  { value: "free", label: "Free" },
  { value: "u50", label: "Under Rs 50/day" },
  { value: "50to200", label: "Rs 50-Rs 200/day" },
  { value: "200p", label: "Rs 200+" },
];

export const RATING_OPTIONS: Option[] = [
  { value: "any", label: "Any rating" },
  { value: "4.5", label: "4.5 stars and up" },
  { value: "4.8", label: "4.8 stars and up" },
];

export const AVAILABILITY_FILTERS: Option[] = [
  { value: "any", label: "Any time" },
  { value: "now", label: "Available now" },
  { value: "week", label: "This week" },
  { value: "weekends", label: "Weekends" },
  { value: "long", label: "Long term" },
];

export const CONDITION_FILTERS: Option[] = [
  { value: "any", label: "Any condition" },
  ...CONDITIONS.map((value) => ({ value, label: value })),
];

const allowed = (options: Option[], value: string | null | undefined) =>
  options.some((option) => option.value === value) ? (value as string) : "any";

function safePlace(value: string | undefined): string {
  const trimmed = value?.trim().slice(0, 80) ?? "";
  return trimmed && trimmed !== "any" ? trimmed : "any";
}

/** Accepts untrusted URL params and returns only supported/safely bounded filter values. */
export function parseFilters(params: Record<string, string | string[] | undefined>): SearchFilters {
  const one = (key: string) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const category = one("cat");
  return {
    q: (one("q") ?? "").slice(0, 80),
    cat: category && isCategoryId(category) ? category : "all",
    city: safePlace(one("city")),
    area: safePlace(one("area")),
    condition: allowed(CONDITION_FILTERS, one("condition")),
    dist: allowed(DISTANCE_OPTIONS, one("dist")),
    price: allowed(PRICE_OPTIONS, one("price")),
    rating: allowed(RATING_OPTIONS, one("rating")),
    avail: allowed(AVAILABILITY_FILTERS, one("avail")),
  };
}

export function filtersToQuery(filters: SearchFilters): string {
  const params = new URLSearchParams();
  (Object.keys(DEFAULT_FILTERS) as (keyof SearchFilters)[]).forEach((key) => {
    const value = key === "q" ? filters.q.trim() : filters[key];
    if (value && value !== DEFAULT_FILTERS[key]) params.set(key, value);
  });
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function activeFilterCount(filters: SearchFilters): number {
  return (["cat", "city", "area", "condition", "dist", "price", "rating", "avail"] as const).filter(
    (key) => filters[key] !== "any" && filters[key] !== "all",
  ).length;
}
