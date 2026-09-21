import { ObjectId, type Filter } from "mongodb";
import { api, created, HttpError, ok, readJson } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/admin";
import { audit } from "@/lib/server/audit";
import { evidenceImages } from "@/lib/server/evidence";
import { collections, type ReportDoc } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { requireVerifiedSession } from "@/lib/server/session";
import { reportCreateSchema } from "@/lib/server/validation";

export const runtime = "nodejs";

const REPORT_CATEGORIES = {
  user: new Set([
    "suspicious_behaviour",
    "abusive_behaviour",
    "scam_fraud",
    "inappropriate_communication",
    "unsafe_behaviour",
    "other",
  ]),
  listing: new Set([
    "fake_listing",
    "prohibited_item",
    "misleading_information",
    "suspicious_listing",
    "duplicate_spam",
    "other",
  ]),
  transaction: new Set([
    "item_not_received",
    "item_not_returned",
    "deposit_issue",
    "damage_disagreement",
    "missing_accessory",
    "unsafe_behaviour",
    "other",
  ]),
  no_show: new Set(["no_show"]),
} as const;

const REPORT_STATUSES = ["open", "reviewing", "resolved", "dismissed"] as const;
type ReportStatus = (typeof REPORT_STATUSES)[number];

function isReportStatus(value: string | null): value is ReportStatus {
  return value !== null && REPORT_STATUSES.some((status) => status === value);
}

export const GET = api(async (request) => {
  const session = await requireVerifiedSession(request);
  requireAdmin(session.user.id);
  await enforceRateLimit(request, "report-admin-list", { windowMs: 60_000, max: 120, userId: session.user.id });
  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 50), 1), 100);
  const status = url.searchParams.get("status");
  const query: Filter<ReportDoc> = isReportStatus(status) ? { status } : {};
  const reports = await collections.reports.find(query).sort({ createdAt: -1 }).limit(limit).toArray();
  return ok({ items: reports });
});

export const POST = api(async (request) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "report-create", { windowMs: 60 * 60_000, max: 12, userId: session.user.id });
  const input = reportCreateSchema.parse(await readJson(request));
  if (!REPORT_CATEGORIES[input.kind].has(input.category)) {
    throw new HttpError(400, "Choose a valid reason for this report type.", "invalid_report_category");
  }
  const evidence = evidenceImages(session.user.id, input.evidence);
  let reportedUserId: string | undefined;
  let listingId: string | undefined;
  let requestId: string | undefined;
  let exchangeId: string | undefined;

  if (input.kind === "user") {
    if (!input.userId || input.userId === session.user.id)
      throw new HttpError(400, "Choose another member to report.", "invalid_target");
    const target = await collections.authUsers.findOne({ id: input.userId }, { projection: { id: 1 } });
    if (!target) throw new HttpError(404, "Member not found.", "not_found");
    reportedUserId = input.userId;
  } else if (input.kind === "listing") {
    if (!input.listingId) throw new HttpError(400, "Choose a listing to report.", "listing_required");
    const listing = await collections.listings.findOne({ id: input.listingId, status: { $ne: "deleted" } });
    if (!listing) throw new HttpError(404, "Listing not found.", "not_found");
    if (listing.ownerId === session.user.id) {
      throw new HttpError(400, "You cannot report your own listing.", "invalid_target");
    }
    listingId = listing.id;
    reportedUserId = listing.ownerId;
  } else {
    if (!input.requestId) throw new HttpError(400, "Choose an exchange to report.", "request_required");
    const transaction = await collections.requests.findOne({ id: input.requestId });
    if (!transaction) throw new HttpError(404, "Exchange not found.", "not_found");
    if (transaction.ownerId !== session.user.id && transaction.borrowerId !== session.user.id) {
      throw new HttpError(403, "You cannot report an unrelated exchange.", "forbidden");
    }
    if (input.kind === "no_show" && !["accepted", "ready_for_pickup"].includes(transaction.status)) {
      throw new HttpError(409, "No-show reporting is not available for this request state.", "invalid_transition");
    }
    const exchange = await collections.exchanges.findOne({ requestId: transaction.id });
    requestId = transaction.id;
    exchangeId = exchange?.id;
    reportedUserId = transaction.ownerId === session.user.id ? transaction.borrowerId : transaction.ownerId;
  }

  const now = new Date();
  const doc: ReportDoc = {
    _id: new ObjectId(),
    id: crypto.randomUUID(),
    kind: input.kind,
    reporterId: session.user.id,
    ...(reportedUserId ? { reportedUserId } : {}),
    ...(listingId ? { listingId } : {}),
    ...(requestId ? { requestId } : {}),
    ...(exchangeId ? { exchangeId } : {}),
    category: input.kind === "no_show" ? "no_show" : input.category,
    description: input.description,
    evidence,
    status: "open",
    createdAt: now,
    updatedAt: now,
  };
  await collections.reports.insertOne(doc);
  await audit({
    actorId: session.user.id,
    action: input.kind === "no_show" ? "request.no_show_reported" : "report.created",
    targetType: input.kind,
    targetId: doc.id,
    metadata: { requestId: requestId ?? null },
  });
  return created({ reportId: doc.id, status: doc.status });
});
