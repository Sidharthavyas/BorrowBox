import "server-only";
import { collections } from "./models";

declare global {
  // eslint-disable-next-line no-var
  var __borrowBoxIndexPromise: Promise<void> | undefined;
}

async function createIndexes() {
  await Promise.all([
    collections.listings.createIndexes([
      { key: { id: 1 }, unique: true, name: "listing_public_id_unique" },
      { key: { slug: 1 }, unique: true, sparse: true, name: "listing_slug_unique" },
      { key: { ownerId: 1, status: 1, createdAt: -1 }, name: "listing_owner_status_created" },
      { key: { status: 1, createdAt: -1, id: -1 }, name: "listing_status_created" },
      // Preserve the existing production index spec/name to avoid an index-options conflict on deploy.
      { key: { status: 1, category: 1, pricePerDay: 1, createdAt: -1 }, name: "listing_search_filters" },
      { key: { status: 1, city: 1, area: 1, createdAt: -1, id: -1 }, name: "listing_city_area_created" },
      { key: { status: 1, area: 1, createdAt: -1, id: -1 }, name: "listing_area_created" },
      { key: { status: 1, condition: 1, createdAt: -1, id: -1 }, name: "listing_condition_created" },
      { key: { status: 1, availability: 1, createdAt: -1, id: -1 }, name: "listing_availability_created" },
      { key: { name: "text", description: "text", tags: "text", area: "text" }, name: "listing_text" },
      { key: { location: "2dsphere" }, sparse: true, name: "listing_geo" },
    ]),
    collections.recentViews.createIndexes([
      { key: { userId: 1, listingId: 1 }, unique: true, name: "recent_view_user_listing_unique" },
      { key: { userId: 1, viewedAt: -1 }, name: "recent_view_user_viewed" },
    ]),
    collections.favorites.createIndexes([
      { key: { userId: 1, listingId: 1 }, unique: true, name: "favorite_user_listing_unique" },
      { key: { userId: 1, createdAt: -1, listingId: -1 }, name: "favorite_user_created" },
      { key: { listingId: 1 }, name: "favorite_listing" },
    ]),
    collections.requests.createIndexes([
      { key: { id: 1 }, unique: true, name: "request_public_id_unique" },
      { key: { ownerId: 1, status: 1, createdAt: -1 }, name: "request_owner_status" },
      { key: { borrowerId: 1, status: 1, createdAt: -1 }, name: "request_borrower_status" },
      { key: { listingId: 1, startDate: 1, endDate: 1, status: 1 }, name: "request_booking_overlap" },
      { key: { "listingSnapshot.image.publicId": 1 }, sparse: true, name: "request_snapshot_image" },
    ]),
    collections.exchanges.createIndexes([
      { key: { id: 1 }, unique: true, name: "exchange_public_id_unique" },
      { key: { requestId: 1 }, unique: true, name: "exchange_request_unique" },
      { key: { ownerId: 1, completedAt: -1 }, name: "exchange_owner" },
      { key: { borrowerId: 1, completedAt: -1 }, name: "exchange_borrower" },
      { key: { returnConfirmBy: 1, completedAt: 1 }, name: "exchange_return_timeout" },
      { key: { overdueAt: 1, returnedAt: 1 }, name: "exchange_overdue" },
      { key: { "pickupEvidence.publicId": 1 }, sparse: true, name: "exchange_pickup_evidence" },
      { key: { "returnEvidence.publicId": 1 }, sparse: true, name: "exchange_return_evidence" },
    ]),
    collections.reviews.createIndexes([
      { key: { id: 1 }, unique: true, name: "review_public_id_unique" },
      { key: { exchangeId: 1, authorId: 1 }, unique: true, name: "review_exchange_author_unique" },
      { key: { recipientId: 1, createdAt: -1 }, name: "review_recipient" },
      { key: { recipientId: 1, publishedAt: -1, createdAt: -1 }, name: "review_recipient_published" },
      { key: { publishedAt: 1, revealAfter: 1 }, name: "review_reveal_due" },
    ]),
    collections.reports.createIndexes([
      { key: { id: 1 }, unique: true, name: "report_public_id_unique" },
      { key: { reporterId: 1, createdAt: -1 }, name: "report_reporter" },
      { key: { status: 1, createdAt: -1 }, name: "report_admin_queue" },
      { key: { exchangeId: 1 }, sparse: true, name: "report_exchange" },
      { key: { "evidence.publicId": 1 }, sparse: true, name: "report_evidence" },
    ]),
    collections.blocks.createIndexes([
      { key: { id: 1 }, unique: true, name: "block_public_id_unique" },
      { key: { blockerId: 1, blockedId: 1 }, unique: true, name: "block_pair_unique" },
      { key: { blockedId: 1, blockerId: 1 }, name: "block_reverse" },
    ]),
    collections.disputes.createIndexes([
      { key: { id: 1 }, unique: true, name: "dispute_public_id_unique" },
      { key: { exchangeId: 1, status: 1 }, name: "dispute_exchange_status" },
      { key: { openedBy: 1, createdAt: -1 }, name: "dispute_opener" },
      { key: { otherParty: 1, createdAt: -1 }, name: "dispute_counterparty" },
      { key: { status: 1, createdAt: -1 }, name: "dispute_admin_queue" },
      { key: { "evidence.publicId": 1 }, sparse: true, name: "dispute_evidence" },
      { key: { "responseEvidence.publicId": 1 }, sparse: true, name: "dispute_response_evidence" },
    ]),
    collections.conversations.createIndexes([
      { key: { id: 1 }, unique: true, name: "conversation_public_id_unique" },
      { key: { participantsKey: 1 }, unique: true, name: "conversation_participants_unique" },
      { key: { participantIds: 1, lastMessageAt: -1, id: -1 }, name: "conversation_participant_cursor" },
      { key: { participantIds: 1, lastMessageAt: -1 }, name: "conversation_participant_last" },
    ]),
    collections.messages.createIndexes([
      { key: { id: 1 }, unique: true, name: "message_public_id_unique" },
      { key: { conversationId: 1, createdAt: 1 }, name: "message_conversation_created" },
      { key: { conversationId: 1, createdAt: -1, id: -1 }, name: "message_conversation_created_desc" },
      { key: { receiverId: 1, readAt: 1, createdAt: -1 }, name: "message_unread" },
    ]),
    collections.rateLimits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "rate_limit_ttl" }),
    collections.audit.createIndexes([
      { key: { id: 1 }, unique: true, name: "audit_public_id_unique" },
      { key: { targetType: 1, targetId: 1, createdAt: -1 }, name: "audit_target_created" },
      { key: { actorId: 1, createdAt: -1 }, name: "audit_actor_created" },
      { key: { action: 1, createdAt: -1 }, name: "audit_action_created" },
    ]),
  ]);
}

export function ensureIndexes() {
  global.__borrowBoxIndexPromise ??= createIndexes().catch((error) => {
    global.__borrowBoxIndexPromise = undefined;
    throw error;
  });
  return global.__borrowBoxIndexPromise;
}
