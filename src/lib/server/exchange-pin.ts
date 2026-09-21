import "server-only";
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from "crypto";
import { TRUST_CONFIG } from "@/lib/trust-config";
import type { PinChallengeDoc } from "./models";

export type PinCheck = "valid" | "invalid" | "expired" | "used" | "locked";

function hashPin(pin: string, salt: string): string {
  return scryptSync(pin, salt, 32).toString("hex");
}

export function createPinChallenge(issuedTo: string, now = new Date()): { pin: string; challenge: PinChallengeDoc } {
  const pin = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const salt = randomBytes(16).toString("hex");
  return {
    pin,
    challenge: {
      hash: hashPin(pin, salt),
      salt,
      expiresAt: new Date(now.getTime() + TRUST_CONFIG.pinTtlMinutes * 60_000),
      attempts: 0,
      maxAttempts: TRUST_CONFIG.pinMaxAttempts,
      usedAt: null,
      issuedTo,
    },
  };
}

export function checkPin(challenge: PinChallengeDoc | null | undefined, pin: string, now = new Date()): PinCheck {
  if (!challenge) return "invalid";
  if (challenge.usedAt) return "used";
  if (challenge.attempts >= challenge.maxAttempts) return "locked";
  if (challenge.expiresAt.getTime() <= now.getTime()) return "expired";
  const supplied = Buffer.from(hashPin(pin, challenge.salt), "hex");
  const expected = Buffer.from(challenge.hash, "hex");
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return "invalid";
  return "valid";
}
