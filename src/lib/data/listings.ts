import type { AvailabilityKey } from "@/lib/types";

export const AVAILABILITY_OPTIONS: readonly { key: AvailabilityKey; label: string }[] = [
  { key: "now", label: "Available now" },
  { key: "week", label: "Available this week" },
  { key: "weekends", label: "Free on weekends" },
  { key: "long", label: "Available for up to 30 days" },
];

export const CONDITIONS = ["Like New", "Good", "Used"] as const;

/** Illustrations an owner can use when they do not have a photo handy. */
export const ART_CHOICES = [
  "tripod",
  "books",
  "calculator",
  "speaker",
  "backpack",
  "controller",
  "racket",
  "ringlight",
  "tent",
  "blazer",
  "powerbank",
  "drill",
  "adapter",
  "table",
  "cricket",
  "headphones",
  "bottle",
  "box",
] as const;
