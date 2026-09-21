import "server-only";
import { HttpError } from "./http";

function adminIds(): Set<string> {
  return new Set(
    (process.env.ADMIN_USER_IDS ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
}

export function isAdmin(userId: string): boolean {
  return adminIds().has(userId);
}

export function requireAdmin(userId: string): void {
  if (!isAdmin(userId)) throw new HttpError(403, "Admin access required.", "forbidden");
}
