import { api, HttpError, ok, readJson } from "@/lib/server/http";
import { isAdmin } from "@/lib/server/admin";
import { audit } from "@/lib/server/audit";
import { evidenceImages } from "@/lib/server/evidence";
import { collections } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { disputeToClient } from "@/lib/server/serializers";
import { requireVerifiedSession } from "@/lib/server/session";
import { disputeActionSchema, publicIdSchema } from "@/lib/server/validation";

export const runtime = "nodejs";

async function idFrom(context: unknown) {
  const params = await (context as { params: Promise<{ id: string }> }).params;
  return publicIdSchema.parse(params.id);
}

export const PATCH = api(async (request, context) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "dispute-update", { windowMs: 60_000, max: 40, userId: session.user.id });
  const id = await idFrom(context);
  const input = disputeActionSchema.parse(await readJson(request));
  const dispute = await collections.disputes.findOne({ id });
  if (!dispute) throw new HttpError(404, "Dispute not found.", "not_found");
  const admin = isAdmin(session.user.id);
  const participant = dispute.openedBy === session.user.id || dispute.otherParty === session.user.id;
  if (!participant && !admin) throw new HttpError(403, "You cannot update this dispute.", "forbidden");
  const now = new Date();
  let event: string;

  if (input.action === "respond") {
    if (session.user.id !== dispute.otherParty)
      throw new HttpError(403, "Only the other participant can respond.", "forbidden");
    if (!["open", "awaiting_response"].includes(dispute.status) || dispute.respondedAt) {
      throw new HttpError(409, "A response has already been recorded.", "invalid_transition");
    }
    if (!input.response) throw new HttpError(400, "Add your response.", "response_required");
    await collections.disputes.updateOne(
      { id, respondedAt: null },
      {
        $set: {
          responseText: input.response,
          responseEvidence: evidenceImages(session.user.id, input.evidence),
          respondedAt: now,
          status: "under_review",
          updatedAt: now,
        },
      },
    );
    event = "dispute.responded";
  } else if (input.action === "withdraw") {
    if (session.user.id !== dispute.openedBy)
      throw new HttpError(403, "Only the person who opened the dispute can withdraw it.", "forbidden");
    if (!["open", "awaiting_response", "under_review"].includes(dispute.status)) {
      throw new HttpError(409, "This dispute can no longer be withdrawn.", "invalid_transition");
    }
    await collections.disputes.updateOne(
      { id, status: dispute.status },
      { $set: { status: "withdrawn", resolvedAt: now, updatedAt: now } },
    );
    event = "dispute.withdrawn";
  } else {
    if (!admin) throw new HttpError(403, "Only an admin can resolve or change dispute status.", "forbidden");
    const status = input.action === "resolve" ? (input.status ?? "resolved") : input.status;
    if (!status) throw new HttpError(400, "Choose a dispute status.", "status_required");
    if (["resolved", "rejected"].includes(status) && (!input.resolution || !input.resolutionReason)) {
      throw new HttpError(400, "A resolution and reason are required.", "resolution_required");
    }
    await collections.disputes.updateOne(
      { id },
      {
        $set: {
          status,
          ...(input.resolution ? { resolution: input.resolution } : {}),
          ...(input.resolutionReason ? { resolutionReason: input.resolutionReason } : {}),
          ...(["resolved", "rejected"].includes(status) ? { resolvedBy: session.user.id, resolvedAt: now } : {}),
          updatedAt: now,
        },
      },
    );
    event = ["resolved", "rejected"].includes(status) ? "dispute.resolved" : "dispute.status_updated";
  }

  await audit({ actorId: session.user.id, action: event, targetType: "dispute", targetId: id });
  const updated = await collections.disputes.findOne({ id });
  if (!updated) throw new Error("Dispute disappeared after update.");
  return ok({ dispute: disputeToClient(updated) });
});
