import "server-only";
import type { Account, BorrowRequest, ChatMessage, Listing, PublicUser, Review } from "@/lib/types";
import { listingCanonicalSlug } from "./listings";
import { deliveryUrl } from "./cloudinary";
import type {
  AuthUserDoc,
  BorrowRequestDoc,
  ListingDoc,
  MessageDoc,
  ProfileDoc,
  ReviewDoc,
} from "./models";

export function listingToClient(doc: ListingDoc, distanceKm: number | null = null): Listing {
  return {
    id: doc.id,
    slug: listingCanonicalSlug(doc),
    name: doc.name,
    category: doc.category,
    art: doc.art as Listing["art"],
    images: doc.images.map((image) => ({
      ...image,
      src: image.publicId ? deliveryUrl(image.publicId) : image.src,
    })),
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

export function publicUserToClient(user: AuthUserDoc, profile: ProfileDoc): PublicUser {
  return {
    id: user.id,
    name: user.name,
    area: profile.area,
    city: profile.city,
    rating: profile.rating,
    exchanges: profile.exchanges,
    lent: profile.lent,
    borrowed: profile.borrowed,
    bio: profile.bio,
    memberSince: user.createdAt.toLocaleString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }),
    verification: {
      phone: profile.phoneVerified,
      email: Boolean(user.emailVerified),
      studentId: profile.studentIdVerified,
    },
  };
}

export function accountToClient(user: AuthUserDoc, profile: ProfileDoc): Account {
  return {
    ...publicUserToClient(user, profile),
    email: user.email,
    phone: profile.phone,
  };
}

export function requestToClient(doc: BorrowRequestDoc): BorrowRequest {
  return {
    id: doc.id,
    listingId: doc.listingId,
    listingSnapshot: {
      name: doc.listingSnapshot.name,
      art: doc.listingSnapshot.art as Listing["art"],
      pricePerDay: doc.listingSnapshot.pricePerDay,
      image: doc.listingSnapshot.image
        ? {
            ...doc.listingSnapshot.image,
            src: doc.listingSnapshot.image.publicId
              ? deliveryUrl(doc.listingSnapshot.image.publicId)
              : doc.listingSnapshot.image.src,
          }
        : undefined,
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
    createdAt: doc.createdAt.getTime(),
    updatedAt: doc.updatedAt.getTime(),
  };
}

export function messageToClient(doc: MessageDoc): ChatMessage {
  return {
    id: doc.id,
    senderId: doc.senderId,
    text: doc.text,
    sentAt: doc.createdAt.getTime(),
  };
}

export function reviewToClient(doc: ReviewDoc, authorName: string): Review {
  return {
    id: doc.id,
    subjectId: doc.recipientId,
    authorName,
    role: doc.role,
    rating: doc.rating,
    text: doc.comment,
    when: doc.createdAt.toLocaleString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }),
  };
}
