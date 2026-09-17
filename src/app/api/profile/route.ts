import { cityForArea, AREAS } from "@/lib/data/places";
import { api, HttpError, ok, readJson } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { auth } from "@/lib/server/auth";
import { collections } from "@/lib/server/models";
import { ensureProfile } from "@/lib/server/profiles";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { accountToClient } from "@/lib/server/serializers";
import { requireSession } from "@/lib/server/session";
import { profilePatchSchema } from "@/lib/server/validation";

export const runtime = "nodejs";

export const GET = api(async (request) => {
  const session = await requireSession(request);
  await enforceRateLimit(request, "profile-read", { windowMs: 60_000, max: 90, userId: session.user.id });
  const profile = await ensureProfile(session);
  const user = await collections.authUsers.findOne({ id: session.user.id });
  if (!user) throw new HttpError(404, "Account not found.", "not_found");
  return ok({ account: accountToClient(user, profile) });
});

export const PATCH = api(async (request) => {
  const session = await requireSession(request);
  await enforceRateLimit(request, "profile-update", { windowMs: 60_000, max: 30, userId: session.user.id });
  const input = profilePatchSchema.parse(await readJson(request));
  await ensureProfile(session);

  if (input.name && input.name !== session.user.name) {
    await auth.api.updateUser({ body: { name: input.name }, headers: request.headers });
  }

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (input.phone !== undefined) patch.phone = input.phone;
  if (input.bio !== undefined) patch.bio = input.bio;
  if (input.area !== undefined) {
    if (!AREAS.includes(input.area)) throw new HttpError(400, "Choose a supported area.", "invalid_area");
    patch.area = input.area;
    patch.city = cityForArea(input.area);
  }
  if (input.notificationPrefs !== undefined) patch.notificationPrefs = input.notificationPrefs;
  if (input.markNotificationsSeen) patch.notificationsSeenAt = new Date();

  await collections.profiles.updateOne({ _id: session.user.id }, { $set: patch });
  const [user, profile] = await Promise.all([
    collections.authUsers.findOne({ id: session.user.id }),
    collections.profiles.findOne({ _id: session.user.id }),
  ]);
  if (!user || !profile) throw new Error("Profile update failed.");
  await audit({ actorId: session.user.id, action: "account.profile_updated", targetType: "user", targetId: session.user.id });
  return ok({ account: accountToClient(user, profile) });
});
