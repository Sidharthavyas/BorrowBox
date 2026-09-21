import type { ArtKey } from "@/components/ui/art-paths";
import type { RiskTier } from "@/lib/risk-tier";

export type { ArtKey, RiskTier };
export type CategoryId = string;
export type Condition = "Like New" | "Good" | "Used";
export type AvailabilityKey = "now" | "week" | "weekends" | "long";

export interface ListingImage {
  src: string;
  width: number;
  height: number;
  publicId?: string;
}

export interface Listing {
  id: string;
  slug: string;
  name: string;
  category: CategoryId;
  art: ArtKey;
  images: ListingImage[];
  pricePerDay: number;
  deposit: number;
  condition: Condition;
  ownerId: string;
  area: string;
  city: string;
  distanceKm: number | null;
  description: string;
  tags: string[];
  availability: AvailabilityKey;
  availabilityLabel: string;
  createdAt: number;
}

export interface Verification {
  email: boolean;
}

export type ReliabilityLabel = "Returns on time" | "Usually returns on time";

/** Explicit server-projected fields that are safe to show publicly. */
export interface PublicUser {
  id: string;
  name: string;
  image?: string | null;
  area: string;
  city: string;
  completedExchanges: number;
  completedLends: number;
  completedBorrows: number;
  ratingAsBorrower: number | null;
  borrowerReviewCount: number;
  ratingAsLender: number | null;
  lenderReviewCount: number;
  reliabilityLabel: ReliabilityLabel | null;
  newToBorrowBox: boolean;
  bio: string;
  memberSince: string;
  verification: Verification;
}

/** Contact fields are returned only to the signed-in account owner. */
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

export interface ConditionEvidence {
  acknowledged: boolean;
  notes: string;
  accessories: string[];
  serialNumber: string;
  existingDamage: string;
  confirmedAt: number | null;
}

export interface VerificationSummary {
  startedAt: number | null;
  confirmedAt: number | null;
  verifiedAt: number | null;
  expiresAt: number | null;
  method: "pin" | null;
}

export interface DepositSummary {
  agreedAmount: number;
  borrowerGivenAt: number | null;
  lenderReceivedAt: number | null;
  lenderReturnedAt: number | null;
  borrowerReceivedAt: number | null;
}

export interface ExchangeSummary {
  id: string;
  riskTier: RiskTier;
  pickupAt: number | null;
  returnedAt: number | null;
  completedAt: number | null;
  overdue: boolean;
  returnConfirmBy: number | null;
  pickupEvidence: ListingImage[];
  returnEvidence: ListingImage[];
  pickupCondition: ConditionEvidence | null;
  returnCondition: ConditionEvidence | null;
  handover: VerificationSummary;
  returnVerification: VerificationSummary;
  deposit: DepositSummary;
  hasOpenDispute: boolean;
}

export interface BorrowRequest {
  id: string;
  listingId: string;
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
  cancellationReason: string | null;
  cancelledAt: number | null;
  cancelledBy: string | null;
  createdAt: number;
  updatedAt: number;
  exchange?: ExchangeSummary | null;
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
  publication: "published" | "pending";
  revealAt: number | null;
}

export interface Dispute {
  id: string;
  exchangeId: string;
  requestId: string;
  openedBy: string;
  otherParty: string;
  type: string;
  description: string;
  requestedAmount: number | null;
  evidence: ListingImage[];
  status: "open" | "awaiting_response" | "under_review" | "resolved" | "rejected" | "withdrawn";
  responseText: string | null;
  responseEvidence: ListingImage[];
  responseDueAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface ListingDraft {
  name: string;
  category: CategoryId;
  description: string;
  pricePerDay: string;
  deposit: string;
  condition: Condition;
  availability: AvailabilityKey;
  city: string;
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
  listings: Listing[];
  favorites: Record<string, string[]>;
  recentlyViewed: Record<string, string[]>;
  drafts: Record<string, ListingDraft | undefined>;
  requests: BorrowRequest[];
  threads: Record<string, ChatMessage[]>;
  notificationPrefs: Record<string, NotificationPrefs>;
  notificationsSeenAt: Record<string, number>;
}
