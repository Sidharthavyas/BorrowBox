import "server-only";
import type { AuthSession } from "./auth";
import { collections, type ProfileDoc } from "./models";

const DEFAULT_PREFS = { requests: true, messages: true } as const;

export async function ensureProfile(session: AuthSession): Promise<ProfileDoc> {
  const now = new Date();
  await collections.profiles.updateOne(
    { _id: session.user.id },
    {
      $setOnInsert: {
        phone: "",
        area: "",
        city: "",
        bio: "",
        rating: null,
        ratingCount: 0,
        exchanges: 0,
        lent: 0,
        borrowed: 0,
        phoneVerified: false,
        studentIdVerified: false,
        notificationPrefs: DEFAULT_PREFS,
        notificationsSeenAt: null,
        createdAt: now,
      },
      $set: { updatedAt: now },
    },
    { upsert: true },
  );
  const profile = await collections.profiles.findOne({ _id: session.user.id });
  if (!profile) throw new Error("Profile creation failed.");
  return profile;
}
