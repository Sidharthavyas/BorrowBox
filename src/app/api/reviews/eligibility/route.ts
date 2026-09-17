import { api, HttpError, ok } from "@/lib/server/http";
import { collections } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { requireVerifiedSession } from "@/lib/server/session";
import { publicIdSchema } from "@/lib/server/validation";

export const runtime = "nodejs";

export const GET = api(async (request) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "review-eligibility", { windowMs: 60_000, max: 60, userId: session.user.id });
  const requestId = publicIdSchema.parse(new URL(request.url).searchParams.get("requestId"));
  const exchange = await collections.exchanges.findOne({ requestId, completedAt: { $ne: null } });
  if (!exchange) throw new HttpError(404, "Completed exchange not found.", "not_found");
  if (exchange.ownerId !== session.user.id && exchange.borrowerId !== session.user.id) {
    throw new HttpError(403, "You cannot review this exchange.", "forbidden");
  }
  const existing = await collections.reviews.findOne(
    { exchangeId: exchange.id, authorId: session.user.id },
    { projection: { id: 1 } },
  );
  return ok({ eligible: !existing, submitted: Boolean(existing) });
});
