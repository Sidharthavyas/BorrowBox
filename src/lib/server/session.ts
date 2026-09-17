import "server-only";
import { auth, type AuthSession } from "./auth";
import { HttpError } from "./http";
import { ensureProfile } from "./profiles";

export async function getSession(request: Request): Promise<AuthSession | null> {
  return auth.api.getSession({ headers: request.headers });
}

export async function requireSession(request: Request): Promise<AuthSession> {
  const session = await getSession(request);
  if (!session) throw new HttpError(401, "Log in to continue.", "unauthenticated");
  return session;
}

export async function requireVerifiedSession(request: Request): Promise<AuthSession> {
  const session = await requireSession(request);
  if (!session.user.emailVerified) {
    throw new HttpError(403, "Verify your email before doing that.", "email_not_verified");
  }
  await ensureProfile(session);
  return session;
}
