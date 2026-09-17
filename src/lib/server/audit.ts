import "server-only";
import { randomUUID } from "crypto";
import { ObjectId } from "mongodb";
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

export async function audit(input: AuditInput): Promise<void> {
  try {
    await collections.audit.insertOne({
      _id: new ObjectId(),
      id: randomUUID(),
      ...input,
      createdAt: new Date(),
    });
  } catch (error) {
    logger.error("audit_write_failed", { action: input.action, error: error instanceof Error ? error.message : "unknown" });
  }
}
