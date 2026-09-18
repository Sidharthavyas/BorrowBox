import "server-only";
import { z } from "zod";

const category = z
  .string()
  .trim()
  .min(2)
  .max(48)
  .regex(/^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/, "Use a valid category.")
  .refine((value) => value !== "all", "Choose a specific category.");
const condition = z.enum(["Like New", "Good", "Used"]);
const availability = z.enum(["now", "week", "weekends", "long"]);
const placePart = z.string().trim().min(2).max(80);
const art = z.enum([
  "tripod",
  "calculator",
  "books",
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
]);

export const publicIdSchema = z.string().uuid();
export const listingRouteKeySchema = z.string().trim().min(2).max(120).regex(/^[a-zA-Z0-9-]+$/);
export const authUserIdSchema = z.string().min(8).max(128);

export const profilePatchSchema = z.object({
  name: z.string().trim().min(2).max(40).optional(),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Use a valid 10-digit Indian mobile number.").optional(),
  city: placePart.optional(),
  area: placePart.optional(),
  bio: z.string().trim().max(160).optional(),
  notificationPrefs: z
    .object({
      requests: z.boolean(),
      messages: z.boolean(),
    })
    .optional(),
  markNotificationsSeen: z.boolean().optional(),
});

const imageRefSchema = z.object({
  publicId: z.string().trim().min(8).max(220),
  width: z.number().int().positive().max(10_000),
  height: z.number().int().positive().max(10_000),
  src: z.string().url().optional(),
});

export const listingCreateSchema = z.object({
  name: z.string().trim().min(3).max(60),
  category,
  art,
  images: z.array(imageRefSchema).max(5),
  pricePerDay: z.number().int().min(0).max(10_000),
  deposit: z.number().int().min(0).max(100_000),
  condition,
  city: placePart,
  area: placePart,
  description: z.string().trim().max(500),
  tags: z.array(z.string().trim().min(1).max(40)).max(12),
  availability,
  availabilityLabel: z.string().trim().min(2).max(100),
});

export const listingPatchSchema = listingCreateSchema.partial().refine((value) => Object.keys(value).length > 0, {
  message: "No changes supplied.",
});

export const searchSchema = z.object({
  q: z.string().trim().max(80).default(""),
  cat: z.union([category, z.literal("all")]).default("all"),
  city: z.string().trim().max(80).default("any"),
  area: z.string().trim().max(80).default("any"),
  condition: z.union([condition, z.literal("any")]).default("any"),
  dist: z.enum(["any", "1", "3", "5"]).default("any"),
  price: z.enum(["any", "free", "u50", "50to200", "200p"]).default("any"),
  rating: z.enum(["any", "4.5", "4.8"]).default("any"),
  avail: z.union([availability, z.literal("any")]).default("any"),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(24),
  location: z.string().trim().max(80).optional(),
});

export const requestCreateSchema = z.object({
  listingId: publicIdSchema,
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  message: z.string().trim().max(300).default(""),
});

export const requestTransitionSchema = z.object({
  action: z.enum(["accept", "decline", "cancel", "ready", "borrowed", "return", "complete"]),
});

export const messageCreateSchema = z.object({
  text: z.string().trim().min(1).max(1000),
});

export const reviewCreateSchema = z.object({
  requestId: publicIdSchema,
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(2).max(1000),
});

export function parseJson<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  return schema.parse(body);
}
