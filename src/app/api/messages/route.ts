import type { Filter } from "mongodb";
import { api, HttpError, ok } from "@/lib/server/http";
import { collections, type ConversationDoc } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { messageToClient, publicUserToClient } from "@/lib/server/serializers";
import { requireVerifiedSession } from "@/lib/server/session";

export const runtime = "nodejs";

type Cursor = { lastMessageAt: string; id: string };

function encodeCursor(doc: ConversationDoc): string {
  if (!doc.lastMessageAt) throw new Error("Cannot paginate an empty conversation.");
  return Buffer.from(
    JSON.stringify({ lastMessageAt: doc.lastMessageAt.toISOString(), id: doc.id } satisfies Cursor),
  ).toString("base64url");
}

function decodeCursor(raw: string | null): Cursor | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Cursor;
    if (!value.lastMessageAt || !value.id || Number.isNaN(Date.parse(value.lastMessageAt))) return null;
    return value;
  } catch {
    return null;
  }
}

export const GET = api(async (request) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "conversation-list", { windowMs: 60_000, max: 90, userId: session.user.id });

  const url = new URL(request.url);
  const rawLimit = url.searchParams.get("limit");
  const limit = rawLimit === null ? 30 : Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new HttpError(400, "Conversation page size must be between 1 and 50.", "invalid_limit");
  }
  const rawCursor = url.searchParams.get("cursor");
  const cursor = decodeCursor(rawCursor);
  if (rawCursor && !cursor) throw new HttpError(400, "Invalid conversation cursor.", "invalid_cursor");

  const query: Filter<ConversationDoc> = {
    participantIds: session.user.id,
    lastMessageAt: { $ne: null },
  };
  if (cursor) {
    const cursorDate = new Date(cursor.lastMessageAt);
    query.$and = [
      { lastMessageAt: { $ne: null } },
      {
        $or: [
          { lastMessageAt: { $lt: cursorDate } },
          { lastMessageAt: cursorDate, id: { $lt: cursor.id } },
        ],
      },
    ];
  }

  const docs = await collections.conversations
    .find(query)
    .sort({ lastMessageAt: -1, id: -1 })
    .limit(limit + 1)
    .toArray();
  const hasMore = docs.length > limit;
  const conversations = hasMore ? docs.slice(0, limit) : docs;

  const lastMessages = await Promise.all(
    conversations.map((conversation) =>
      collections.messages.find({ conversationId: conversation.id }).sort({ createdAt: -1 }).limit(1).next(),
    ),
  );
  const otherIds = conversations.map(
    (conversation) => conversation.participantIds.find((id) => id !== session.user.id) ?? session.user.id,
  );
  const [users, profiles] = await Promise.all([
    collections.authUsers.find({ id: { $in: otherIds } }).toArray(),
    collections.profiles.find({ _id: { $in: otherIds } }).toArray(),
  ]);
  const profileMap = new Map(profiles.map((profile) => [profile._id, profile]));
  const publicUsers = Object.fromEntries(users.flatMap((user) => {
    const profile = profileMap.get(user.id);
    return profile ? [[user.id, publicUserToClient(user, profile)]] : [];
  }));

  return ok({
    conversations: conversations.map((conversation, index) => ({
      id: conversation.id,
      otherId: otherIds[index],
      lastMessage: lastMessages[index] ? messageToClient(lastMessages[index]!) : null,
    })),
    users: publicUsers,
    nextCursor: hasMore && conversations.length ? encodeCursor(conversations[conversations.length - 1]) : null,
  });
});
