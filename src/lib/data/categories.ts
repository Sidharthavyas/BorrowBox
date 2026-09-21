import type { IconName } from "@/components/ui/icon-paths";
import type { CategoryId } from "@/lib/types";

export interface Category {
  id: CategoryId | "all";
  label: string;
  icon: IconName;
}

export const CATEGORIES: readonly Category[] = [
  { id: "all", label: "All", icon: "grid" },
  { id: "study", label: "Study", icon: "book" },
  { id: "elec", label: "Electronics", icon: "bolt" },
  { id: "out", label: "Outdoors", icon: "tent" },
  { id: "fash", label: "Fashion", icon: "shirt" },
  { id: "sport", label: "Sports", icon: "racket" },
  { id: "tools", label: "Tools", icon: "tool" },
  { id: "home", label: "Home", icon: "sofa" },
  { id: "game", label: "Gaming", icon: "gamepad" },
];

export const LISTABLE_CATEGORIES = CATEGORIES.filter((c): c is Category & { id: CategoryId } => c.id !== "all");

/** Stable id for user-created categories. */
export function categoryIdFromLabel(label: string): CategoryId {
  const slug = label
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
  if (!slug) return "other";
  return slug === "all" ? "all-items" : slug;
}

function titleCaseCategory(id: string): string {
  return id
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim();
}

export function categoryLabel(id: string): string {
  const known = CATEGORIES.find((c) => c.id === id)?.label;
  return known ?? (titleCaseCategory(id) || "Other");
}

export function isCategoryId(value: string): value is CategoryId {
  return /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/.test(value);
}

export function categoryOptions(extra: readonly string[] = []): Category[] {
  const seen = new Set<string>();
  const all = [
    ...LISTABLE_CATEGORIES,
    ...extra.map((id) => ({ id, label: categoryLabel(id), icon: "grid" as IconName })),
  ];
  return all.filter((category) => {
    if (category.id === "all" || !isCategoryId(category.id) || seen.has(category.id)) return false;
    seen.add(category.id);
    return true;
  });
}
