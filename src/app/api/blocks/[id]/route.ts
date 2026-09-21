import { ObjectId } from "mongodb";
import { api, created, HttpError, noContent, ok } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { collections } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { requireVerifiedSession } from "@/lib/server/session";
import { authUserIdSchema } from "@/lib/server/validation";

export const runtime = "nodejs";

async function idFrom(context: unknown) {
  const params = await (context as { params: Promise<{ id: string }> }).params;
  return authUserIdSchema.parse(params.id);
}

export const GET = api(async (request, context) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "block-read", { windowMs: 60_000, max: 120, userId: session.user.id });
  const otherId = await idFrom(context);
  const [blockedByMe, blockingMe] = await Promise.all([
    collections.blocks.findOne({ blockerId: session.user.id, blockedId: otherId }, { projection: { id: 1 } }),
    collections.blocks.findOne({ blockerId: otherId, blockedId: session.user.id }, { projection: { id: 1 } }),
  ]);
  return ok({ blockedByMe: Boolean(blockedByMe), blockingMe: Boolean(blockingMe) });
});

export const POST = api(async (request, context) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "block-create", { windowMs: 60 * 60_000, max: 30, userId: session.user.id });
  const blockedId = await idFrom(context);
  if (blockedId === session.user.id) throw new HttpError(400, "You cannot block yourself.", "invalid_target");
  const target = await collections.authUsers.findOne({ id: blockedId }, { projection: { id: 1 } });
  if (!target) throw new HttpError(404, "Member not found.", "not_found");
  const now = new Date();
  const id = crypto.randomUUID();
  const result = await collections.blocks.updateOne(
    { blockerId: session.user.id, blockedId },
    { $setOnInsert: { _id: new ObjectId(), id, blockerId: session.user.id, blockedId, createdAt: now } },
    { upsert: true },
  );
  if (result.upsertedCount) {
    await audit({ actorId: session.user.id, action: "user.blocked", targetType: "user", targetId: blockedId });
  }
  return created({ blocked: true });
});

export const DELETE = api(async (request, context) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "block-delete", { windowMs: 60_000, max: 30, userId: session.user.id });
  const blockedId = await idFrom(context);
  const result = await collections.blocks.deleteOne({ blockerId: session.user.id, blockedId });
  if (result.deletedCount) {
    await audit({ actorId: session.user.id, action: "user.unblocked", targetType: "user", targetId: blockedId });
  }
  return noContent();
});
