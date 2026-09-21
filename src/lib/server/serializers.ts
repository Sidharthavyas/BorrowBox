import "server-only";
import type {
  BorrowRequest,
  ChatMessage,
  ConditionEvidence,
  Dispute,
  ExchangeSummary,
  Listing,
  Review,
} from "@/lib/types";
import { riskTierFor } from "@/lib/risk-tier";
import { deliveryUrl } from "./cloudinary";
import { listingCanonicalSlug } from "./listings";
import type {
  BorrowRequestDoc,
  ConditionEvidenceDoc,
  DisputeDoc,
  ExchangeDoc,
  ListingDoc,
  MessageDoc,
  ReviewDoc,
} from "./models";
import { reviewIsPublished } from "./reviews";

function imageToClient(image: ListingDoc["images"][number]) {
  return {
    ...image,
    src: image.publicId ? deliveryUrl(image.publicId) : image.src,
  };
}

export function listingToClient(doc: ListingDoc, distanceKm: number | null = null): Listing {
  return {
    id: doc.id,
    slug: listingCanonicalSlug(doc),
    name: doc.name,
    category: doc.category,
    art: doc.art as Listing["art"],
    images: doc.images.map(imageToClient),
    pricePerDay: doc.pricePerDay,
    deposit: doc.deposit,
    condition: doc.condition,
    ownerId: doc.ownerId,
    area: doc.area,
    city: doc.city,
    distanceKm,
    description: doc.description,
    tags: doc.tags,
    availability: doc.availability,
    availabilityLabel: doc.availabilityLabel,
    createdAt: doc.createdAt.getTime(),
  };
}

function conditionToClient(value: ConditionEvidenceDoc | null | undefined): ConditionEvidence | null {
  if (!value) return null;
  return {
    acknowledged: value.acknowledged,
    notes: value.notes,
    accessories: value.accessories,
    serialNumber: value.serialNumber,
    existingDamage: value.existingDamage,
    confirmedAt: value.confirmedAt.getTime(),
  };
}

const time = (value: Date | null | undefined) => value?.getTime() ?? null;

export function exchangeToClient(doc: ExchangeDoc, request: BorrowRequestDoc, hasOpenDispute = false): ExchangeSummary {
  const handover = doc.handover;
  const returnVerification = doc.returnVerification;
  return {
    id: doc.id,
    riskTier: doc.riskTier ?? riskTierFor(request.listingSnapshot.pricePerDay, request.deposit),
    pickupAt: time(doc.pickupAt),
    returnedAt: time(doc.returnedAt),
    completedAt: time(doc.completedAt),
    overdue: Boolean(doc.overdueAt && !doc.returnedAt),
    returnConfirmBy: time(doc.returnConfirmBy),
    pickupEvidence: doc.pickupEvidence.map(imageToClient),
    returnEvidence: doc.returnEvidence.map(imageToClient),
    pickupCondition: conditionToClient(doc.pickupCondition),
    returnCondition: conditionToClient(doc.returnCondition),
    handover: {
      startedAt: time(handover?.startedAt),
      confirmedAt: time(handover?.conditionConfirmedAt),
      verifiedAt: time(handover?.verifiedAt),
      expiresAt: time(handover?.challenge?.expiresAt),
      method: handover?.method ?? null,
    },
    returnVerification: {
      startedAt: time(returnVerification?.startedAt ?? doc.returnStartedAt),
      confirmedAt: time(returnVerification?.conditionConfirmedAt),
      verifiedAt: time(returnVerification?.verifiedAt),
      expiresAt: time(returnVerification?.challenge?.expiresAt),
      method: returnVerification?.method ?? null,
    },
    deposit: {
      agreedAmount: doc.depositRecord?.agreedAmount ?? request.deposit,
      borrowerGivenAt: time(doc.depositRecord?.borrowerGivenAt),
      lenderReceivedAt: time(doc.depositRecord?.lenderReceivedAt),
      lenderReturnedAt: time(doc.depositRecord?.lenderReturnedAt),
      borrowerReceivedAt: time(doc.depositRecord?.borrowerReceivedAt),
    },
    hasOpenDispute,
  };
}

export function requestToClient(
  doc: BorrowRequestDoc,
  exchange?: ExchangeDoc | null,
  hasOpenDispute = false,
): BorrowRequest {
  return {
    id: doc.id,
    listingId: doc.listingId,
    listingSnapshot: {
      name: doc.listingSnapshot.name,
      art: doc.listingSnapshot.art as Listing["art"],
      pricePerDay: doc.listingSnapshot.pricePerDay,
      image: doc.listingSnapshot.image ? imageToClient(doc.listingSnapshot.image) : undefined,
    },
    borrowerId: doc.borrowerId,
    ownerId: doc.ownerId,
    startDate: doc.startDate,
    endDate: doc.endDate,
    days: doc.days,
    rental: doc.rental,
    deposit: doc.deposit,
    status: doc.status,
    message: doc.message,
    cancellationReason: doc.cancellationReason ?? null,
    cancelledAt: time(doc.cancelledAt),
    cancelledBy: doc.cancelledBy ?? null,
    createdAt: doc.createdAt.getTime(),
    updatedAt: doc.updatedAt.getTime(),
    exchange: exchange ? exchangeToClient(exchange, doc, hasOpenDispute) : null,
  };
}

export function messageToClient(doc: MessageDoc): ChatMessage {
  return { id: doc.id, senderId: doc.senderId, text: doc.text, sentAt: doc.createdAt.getTime() };
}

export function reviewToClient(doc: ReviewDoc, authorName: string, roleOverride?: "Lender" | "Borrower"): Review {
  return {
    id: doc.id,
    subjectId: doc.recipientId,
    authorName,
    role: roleOverride ?? doc.role,
    rating: doc.rating,
    text: doc.comment,
    when: doc.createdAt.toLocaleString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }),
    publication: reviewIsPublished(doc) ? "published" : "pending",
    revealAt: time(doc.revealAfter),
  };
}

export function disputeToClient(doc: DisputeDoc): Dispute {
  return {
    id: doc.id,
    exchangeId: doc.exchangeId,
    requestId: doc.requestId,
    openedBy: doc.openedBy,
    otherParty: doc.otherParty,
    type: doc.type,
    description: doc.description,
    requestedAmount: doc.requestedAmount,
    evidence: doc.evidence.map(imageToClient),
    status: doc.status,
    responseText: doc.responseText,
    responseEvidence: doc.responseEvidence.map(imageToClient),
    responseDueAt: time(doc.responseDueAt),
    createdAt: doc.createdAt.getTime(),
    updatedAt: doc.updatedAt.getTime(),
  };
}
