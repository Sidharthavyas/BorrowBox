
import { ObjectId, UUID, type Filter, type FindOptions } from "mongodb";
import type {
  AvailabilityKey,
  CategoryId,
  Condition,
  ListingImage,
  NotificationPrefs,
  RequestStatus,
} from "@/lib/types";
import { db } from "./db";

export interface AuthUserDoc {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface RawAuthUserDoc {
  _id: string | UUID;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function authMongoIds(id: string): Array<string | UUID> {
  const ids: Array<string | UUID> = [id];
  try {
    ids.unshift(new UUID(id));
  } catch {
    // Better Auth may use a non-UUID string ID in another environment.
  }
  return ids;
}

function mapAuthUserFilter(filter: Filter<AuthUserDoc>): Filter<RawAuthUserDoc> {
  const source = filter as Record<string, unknown>;
  const mapped: Record<string, unknown> = { ...source };
  const id = source.id;
  delete mapped.id;

  if (typeof id === "string") {
    mapped._id = { $in: authMongoIds(id) };
  } else if (id && typeof id === "object" && "$in" in id) {
    const values = (id as { $in?: unknown[] }).$in ?? [];
    mapped._id = {
      $in: values.flatMap((value) => (typeof value === "string" ? authMongoIds(value) : [value])),
    };
  } else if (id !== undefined) {
    mapped._id = id;
  }

  return mapped as Filter<RawAuthUserDoc>;
}

function mapAuthUserOptions(options?: FindOptions<AuthUserDoc>): FindOptions<RawAuthUserDoc> | undefined {
  if (!options) return undefined;
  const mapped = { ...options } as unknown as FindOptions<RawAuthUserDoc>;
  if (options.projection) {
    const projection = { ...options.projection } as Record<string, unknown>;
    if ("id" in projection) {
      projection._id = projection.id;
      delete projection.id;
    }
    mapped.projection = projection;
  }
  return mapped;
}

function toAuthUser(doc: RawAuthUserDoc): AuthUserDoc {
  const { _id, ...rest } = doc;
  return {
    ...rest,
    id: typeof _id === "string" ? _id : _id.toString(),
  };
}

const rawAuthUsers = db.collection<RawAuthUserDoc>("user");

const authUsers = {
  async findOne(filter: Filter<AuthUserDoc>, options?: FindOptions<AuthUserDoc>): Promise<AuthUserDoc | null> {
    const doc = await rawAuthUsers.findOne(mapAuthUserFilter(filter), mapAuthUserOptions(options));
    return doc ? toAuthUser(doc) : null;
  },
  find(filter: Filter<AuthUserDoc>, options?: FindOptions<AuthUserDoc>) {
    return rawAuthUsers.find(mapAuthUserFilter(filter), mapAuthUserOptions(options)).map(toAuthUser);
  },
};

export interface ProfileDoc {
  _id: string;
  phone: string;
  area: string;
  city: string;
  bio: string;
  rating: number | null;
  ratingCount: number;
  exchanges: number;
  lent: number;
  borrowed: number;
  phoneVerified: boolean;
  studentIdVerified: boolean;
  notificationPrefs: NotificationPrefs;
  notificationsSeenAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type ListingStatus = "active" | "paused" | "deleted";

export interface ListingDoc {
  _id: ObjectId;
  id: string;
  slug?: string;
  ownerId: string;
  name: string;
  category: CategoryId;
  art: string;
  images: ListingImage[];
  pricePerDay: number;
  deposit: number;
  condition: Condition;
  area: string;
  city: string;
  location?: { type: "Point"; coordinates: [number, number] };
  description: string;
  tags: string[];
  availability: AvailabilityKey;
  availabilityLabel: string;
  status: ListingStatus;
  bookingVersion: number;
  createdAt: Date;
  updatedAt: Date;
}


export interface RecentViewDoc {
  _id: ObjectId;
  userId: string;
  listingId: string;
  viewedAt: Date;
}

export interface FavoriteDoc {
  _id: ObjectId;
  userId: string;
  listingId: string;
  createdAt: Date;
}

export interface BorrowRequestDoc {
  _id: ObjectId;
  id: string;
  listingId: string;
  listingSnapshot: {
    name: string;
    art: string;
    pricePerDay: number;
    image?: ListingImage;
  };
  borrowerId: string;
  ownerId: string;
  startDate: string;
  endDate: string;
  days: number;
  rental: number;
  deposit: number;
  status: RequestStatus;
  message: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ExchangeDoc {
  _id: ObjectId;
  id: string;
  requestId: string;
  listingId: string;
  borrowerId: string;
  ownerId: string;
  pickupAt: Date | null;
  returnedAt: Date | null;
  pickupEvidence: ListingImage[];
  returnEvidence: ListingImage[];
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReviewDoc {
  _id: ObjectId;
  id: string;
  authorId: string;
  recipientId: string;
  exchangeId: string;
  role: "Lender" | "Borrower";
  rating: number;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ConversationDoc {
  _id: ObjectId;
  id: string;
  participantIds: [string, string];
  participantsKey: string;
  lastMessageAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MessageDoc {
  _id: ObjectId;
  id: string;
  conversationId: string;
  senderId: string;
  receiverId: string;
  text: string;
  readAt: Date | null;
  createdAt: Date;
}

export interface RateLimitDoc {
  _id: string;
  count: number;
  expiresAt: Date;
}

export interface AuditEventDoc {
  _id: ObjectId;
  id: string;
  actorId: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, string | number | boolean | null>;
  requestId?: string;
  createdAt: Date;
}

export const collections = {
  authUsers,
  profiles: db.collection<ProfileDoc>("profiles"),
  listings: db.collection<ListingDoc>("listings"),
  favorites: db.collection<FavoriteDoc>("favorites"),
  recentViews: db.collection<RecentViewDoc>("recentViews"),
  requests: db.collection<BorrowRequestDoc>("borrowRequests"),
  exchanges: db.collection<ExchangeDoc>("exchanges"),
  reviews: db.collection<ReviewDoc>("reviews"),
  conversations: db.collection<ConversationDoc>("conversations"),
  messages: db.collection<MessageDoc>("messages"),
  rateLimits: db.collection<RateLimitDoc>("appRateLimits"),
  audit: db.collection<AuditEventDoc>("auditEvents"),
};