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

export function categoryLabel(id: string): string {
  return CATEGORIES.find((c) => c.id === id)?.label ?? "Other";
}

export function isCategoryId(value: string): value is CategoryId {
  return LISTABLE_CATEGORIES.some((c) => c.id === value);
}
