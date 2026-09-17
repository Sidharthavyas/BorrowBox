import "server-only";
import { createHash } from "crypto";
import { collections } from "./models";
import { HttpError } from "./http";

interface RateLimitOptions {
  windowMs: number;
  max: number;
  userId?: string;
}

function clientAddress(request: Request): string {
  const cf = request.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const vercel = request.headers.get("x-vercel-forwarded-for")?.split(",").at(-1)?.trim();
  if (vercel) return vercel;
  return "unresolved";
}

function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export async function enforceRateLimit(request: Request, scope: string, options: RateLimitOptions): Promise<void> {
  const now = Date.now();
  const bucket = Math.floor(now / options.windowMs);
  const subject = options.userId ? `user:${options.userId}` : `ip:${clientAddress(request)}`;
  const key = digest(`${scope}|${subject}|${bucket}`);
  const expiresAt = new Date((bucket + 2) * options.windowMs);

  await collections.rateLimits.updateOne(
    { _id: key },
    {
      $inc: { count: 1 },
      $setOnInsert: { expiresAt },
    },
    { upsert: true },
  );
  const doc = await collections.rateLimits.findOne({ _id: key }, { projection: { count: 1 } });
  if ((doc?.count ?? 0) > options.max) {
    throw new HttpError(429, "Too many requests. Please try again shortly.", "rate_limited");
  }
}
