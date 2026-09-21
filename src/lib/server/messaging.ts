import "server-only";
import { ObjectId } from "mongodb";
import { assertInteractionAllowed } from "./blocks";
import { collections } from "./models";

export function participantsKey(a: string, b: string): string {
  return [a, b].sort().join("__");
}

export async function ensureConversation(a: string, b: string) {
  const key = participantsKey(a, b);
  const now = new Date();
  await collections.conversations.updateOne(
    { participantsKey: key },
    {
      $setOnInsert: {
        _id: new ObjectId(),
        id: crypto.randomUUID(),
        participantIds: [a, b].sort() as [string, string],
        participantsKey: key,
        lastMessageAt: null,
        createdAt: now,
      },
      $set: { updatedAt: now },
    },
    { upsert: true },
  );
  const conversation = await collections.conversations.findOne({ participantsKey: key });
  if (!conversation) throw new Error("Conversation creation failed.");
  return conversation;
}

export async function persistMessage(senderId: string, receiverId: string, text: string) {
  await assertInteractionAllowed(senderId, receiverId);
  const conversation = await ensureConversation(senderId, receiverId);
  const now = new Date();
  const message = {
    _id: new ObjectId(),
    id: crypto.randomUUID(),
    conversationId: conversation.id,
    senderId,
    receiverId,
    text,
    readAt: null,
    createdAt: now,
  };
  await collections.messages.insertOne(message);
  await collections.conversations.updateOne({ id: conversation.id }, { $set: { lastMessageAt: now, updatedAt: now } });
  return message;
}
