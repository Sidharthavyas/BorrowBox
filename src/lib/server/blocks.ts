import "server-only";
import { HttpError } from "./http";
import { collections } from "./models";

export async function interactionBlocked(a: string, b: string): Promise<boolean> {
  const block = await collections.blocks.findOne(
    {
      $or: [
        { blockerId: a, blockedId: b },
        { blockerId: b, blockedId: a },
      ],
    },
    { projection: { id: 1 } },
  );
  return Boolean(block);
}

export async function assertInteractionAllowed(a: string, b: string): Promise<void> {
  if (await interactionBlocked(a, b)) {
    throw new HttpError(403, "This interaction is unavailable.", "interaction_blocked");
  }
}
