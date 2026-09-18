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
    ]),
    collections.reviews.createIndexes([
      { key: { id: 1 }, unique: true, name: "review_public_id_unique" },
      { key: { exchangeId: 1, authorId: 1 }, unique: true, name: "review_exchange_author_unique" },
      { key: { recipientId: 1, createdAt: -1 }, name: "review_recipient" },
    ]),
    collections.conversations.createIndexes([
      { key: { id: 1 }, unique: true, name: "conversation_public_id_unique" },
      { key: { participantsKey: 1 }, unique: true, name: "conversation_participants_unique" },
      { key: { participantIds: 1, lastMessageAt: -1, id: -1 }, name: "conversation_participant_cursor" },
    ]),
    collections.messages.createIndexes([
      { key: { id: 1 }, unique: true, name: "message_public_id_unique" },
      { key: { conversationId: 1, createdAt: 1 }, name: "message_conversation_created" },
      { key: { receiverId: 1, readAt: 1, createdAt: -1 }, name: "message_unread" },
    ]),
    collections.rateLimits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "rate_limit_ttl" }),
    collections.audit.createIndexes([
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
