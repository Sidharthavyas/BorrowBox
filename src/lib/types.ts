import type { ArtKey } from "@/components/ui/art-paths";

export type { ArtKey };

export type CategoryId = "study" | "elec" | "out" | "fash" | "sport" | "tools" | "home" | "game";

export type Condition = "Like New" | "Good" | "Used";

/** Normalised availability bucket, used by search filters. */
export type AvailabilityKey = "now" | "week" | "weekends" | "long";

/**
 * An image attached to a listing.
 * `src` is a Cloudinary delivery URL. `publicId` is the private asset identifier
 * used by the server for ownership checks and cleanup.
 */
export interface ListingImage {
  src: string;
  width: number;
  height: number;
  publicId?: string;
}

export interface Listing {
  id: string;
  name: string;
  category: CategoryId;
  art: ArtKey;
  images: ListingImage[];
  pricePerDay: number;
  deposit: number;
  condition: Condition;
  ownerId: string;
  /** Approximate locality only. Exact addresses are never stored or shown. */
  area: string;
  city: string;
  /** Approximate distance from the current viewer when computed server-side. */
  distanceKm: number | null;
  description: string;
  tags: string[];
  availability: AvailabilityKey;
  availabilityLabel: string;
  createdAt: number;
}

export interface Verification {
  phone: boolean;
  email: boolean;
  studentId: boolean;
}

/** Everything about a member that is safe to show to other people. */
export interface PublicUser {
  id: string;
  name: string;
  area: string;
  city: string;
  rating: number | null;
  exchanges: number;
  lent: number;
  borrowed: number;
  bio: string;
  memberSince: string;
  verification: Verification;
}

/** A signed-in member account. Contact details are only returned to the account holder. */
export interface Account extends PublicUser {
  email: string;
  phone: string;
}

export type RequestStatus =
  | "pending"
  | "accepted"
  | "ready_for_pickup"
  | "borrowed"
  | "return_pending"
  | "completed"
  | "declined"
  | "cancelled"
  | "expired";

export interface BorrowRequest {
  id: string;
  listingId: string;
  /** Kept so the request still reads correctly if the listing is removed later. */
  listingSnapshot: Pick<Listing, "name" | "art" | "pricePerDay"> & { image?: ListingImage };
  borrowerId: string;
  ownerId: string;
  startDate: string;
  endDate: string;
  days: number;
  rental: number;
  deposit: number;
  status: RequestStatus;
  message: string;
  createdAt: number;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  text: string;
  sentAt: number;
}

export interface Review {
  id: string;
  subjectId: string;
  authorName: string;
  role: "Lender" | "Borrower";
  rating: number;
  text: string;
  when: string;
}

export interface ListingDraft {
  name: string;
  category: CategoryId;
  description: string;
  pricePerDay: string;
  deposit: string;
  condition: Condition;
  availability: AvailabilityKey;
  area: string;
  art: ArtKey;
  images: ListingImage[];
}

export interface NotificationPrefs {
  requests: boolean;
  messages: boolean;
}

export interface AppState {
  version: 2;
  onboarded: boolean;
  location: string;
  session: { accountId: string } | null;
  accounts: Record<string, Account>;
  /** Server-backed listings currently cached by the client. */
  listings: Listing[];
  /** Keyed by account id, or `guest` when signed out. */
  favorites: Record<string, string[]>;
  recentlyViewed: Record<string, string[]>;
  drafts: Record<string, ListingDraft | undefined>;
  requests: BorrowRequest[];
  /** Keyed by `threadKey(a, b)`. */
  threads: Record<string, ChatMessage[]>;
  notificationPrefs: Record<string, NotificationPrefs>;
  notificationsSeenAt: Record<string, number>;
}
