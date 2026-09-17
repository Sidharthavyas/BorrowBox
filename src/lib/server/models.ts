import "server-only";
import { ObjectId } from "mongodb";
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
  authUsers: db.collection<AuthUserDoc>("user"),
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
