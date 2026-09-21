import type { Filter } from "mongodb";
import { api, created, HttpError, ok, readJson } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { assertInteractionAllowed } from "@/lib/server/blocks";
import { ensureConversation, participantsKey, persistMessage } from "@/lib/server/messaging";
import { collections, type MessageDoc } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { messageToClient } from "@/lib/server/serializers";
import { loadPublicUser } from "@/lib/server/trust-profile";
import { requireVerifiedSession } from "@/lib/server/session";
import { authUserIdSchema, messageCreateSchema } from "@/lib/server/validation";

export const runtime = "nodejs";

async function otherId(context: unknown) {
  const params = await (context as { params: Promise<{ id: string }> }).params;
  return authUserIdSchema.parse(params.id);
}

export const GET = api(async (request, context) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "message-read", { windowMs: 60_000, max: 120, userId: session.user.id });
  const other = await otherId(context);
  if (other === session.user.id) throw new HttpError(400, "Choose another member.", "invalid_recipient");
  const user = await loadPublicUser(other);
  if (!user) throw new HttpError(404, "Member not found.", "not_found");

  const key = participantsKey(session.user.id, other);
  let conversation = await collections.conversations.findOne({ participantsKey: key });
  if (!conversation) {
    await assertInteractionAllowed(session.user.id, other);
    conversation = await ensureConversation(session.user.id, other);
  }
  const url = new URL(request.url);
  const before = url.searchParams.get("before");
  const query: Filter<MessageDoc> = { conversationId: conversation.id };
  if (before) {
    const date = new Date(before);
    if (Number.isNaN(date.getTime())) throw new HttpError(400, "Invalid message cursor.", "invalid_cursor");
    query.createdAt = { $lt: date };
  }
  const docs = await collections.messages.find(query).sort({ createdAt: -1 }).limit(51).toArray();
  const hasMore = docs.length > 50;
  const page = (hasMore ? docs.slice(0, 50) : docs).reverse();
  await collections.messages.updateMany(
    { conversationId: conversation.id, receiverId: session.user.id, readAt: null },
    { $set: { readAt: new Date() } },
  );
  return ok({
    messages: page.map(messageToClient),
    other: user,
    nextBefore: hasMore && page.length ? page[0].createdAt.toISOString() : null,
  });
});

export const POST = api(async (request, context) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "message-send", { windowMs: 60_000, max: 45, userId: session.user.id });
  const other = await otherId(context);
  if (other === session.user.id) throw new HttpError(400, "You cannot message yourself.", "invalid_recipient");
  const exists = await collections.authUsers.findOne({ id: other }, { projection: { id: 1 } });
  if (!exists) throw new HttpError(404, "Member not found.", "not_found");
  const input = messageCreateSchema.parse(await readJson(request));
  const doc = await persistMessage(session.user.id, other, input.text);
  await audit({ actorId: session.user.id, action: "message.sent", targetType: "user", targetId: other });
  return created({ message: messageToClient(doc) });
});
