import { api, HttpError, ok, readJson } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/admin";
import { audit } from "@/lib/server/audit";
import { collections } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { requireVerifiedSession } from "@/lib/server/session";
import { publicIdSchema, reportPatchSchema } from "@/lib/server/validation";

export const runtime = "nodejs";

export const PATCH = api(async (request, context) => {
  const session = await requireVerifiedSession(request);
  requireAdmin(session.user.id);
  await enforceRateLimit(request, "report-admin-update", { windowMs: 60_000, max: 60, userId: session.user.id });
  const params = await (context as { params: Promise<{ id: string }> }).params;
  const id = publicIdSchema.parse(params.id);
  const input = reportPatchSchema.parse(await readJson(request));
  const now = new Date();
  const result = await collections.reports.updateOne({ id }, { $set: { status: input.status, updatedAt: now } });
  if (!result.matchedCount) throw new HttpError(404, "Report not found.", "not_found");
  await audit({
    actorId: session.user.id,
    action: "report.status_updated",
    targetType: "report",
    targetId: id,
    metadata: { status: input.status },
  });
  return ok({ id, status: input.status });
});
