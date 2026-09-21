import "server-only";
import { randomUUID } from "crypto";
import { ObjectId, type ClientSession } from "mongodb";
import { collections } from "./models";
import { logger } from "./logger";

interface AuditInput {
  actorId: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, string | number | boolean | null>;
  requestId?: string;
}

interface AuditOptions {
  session?: ClientSession;
  /** Security/custody state changes must fail if their audit record cannot be written. */
  strict?: boolean;
}

export async function audit(input: AuditInput, options: AuditOptions = {}): Promise<void> {
  try {
    await collections.audit.insertOne(
      { _id: new ObjectId(), id: randomUUID(), ...input, createdAt: new Date() },
      options.session ? { session: options.session } : undefined,
    );
  } catch (error) {
    logger.error("audit_write_failed", {
      action: input.action,
      error: error instanceof Error ? error.message : "unknown",
    });
    if (options.strict) throw error;
  }
}
