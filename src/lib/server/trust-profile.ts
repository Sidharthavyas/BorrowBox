import "server-only";
import type { Account, PublicUser, ReliabilityLabel } from "@/lib/types";
import { TRUST_CONFIG } from "@/lib/trust-config";
import { collections, type AuthUserDoc, type ProfileDoc } from "./models";
import { publishedReviewFilter } from "./reviews";

interface TrustStats {
  completedExchanges: number;
  completedLends: number;
  completedBorrows: number;
  ratingAsBorrower: number | null;
  borrowerReviewCount: number;
  ratingAsLender: number | null;
  lenderReviewCount: number;
  reliabilityLabel: ReliabilityLabel | null;
}

export function publicDisplayName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "BorrowHere member";
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts.at(-1)?.charAt(0).toUpperCase()}.`;
}

function average(values: number[]): number | null {
  if (values.length < TRUST_CONFIG.roleRatingMinimumReviews) return null;
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}

export async function trustStatsFor(ids: string[]): Promise<Map<string, TrustStats>> {
  const unique = [...new Set(ids)].filter(Boolean);
  const empty = new Map<string, TrustStats>();
  for (const id of unique) {
    empty.set(id, {
      completedExchanges: 0,
      completedLends: 0,
      completedBorrows: 0,
      ratingAsBorrower: null,
      borrowerReviewCount: 0,
      ratingAsLender: null,
      lenderReviewCount: 0,
      reliabilityLabel: null,
    });
  }
  if (!unique.length) return empty;

  const exchanges = await collections.exchanges
    .find({ completedAt: { $ne: null }, $or: [{ ownerId: { $in: unique } }, { borrowerId: { $in: unique } }] })
    .toArray();
  const exchangeById = new Map(exchanges.map((exchange) => [exchange.id, exchange]));
  const reviewDocs = await collections.reviews
    .find({ recipientId: { $in: unique }, ...publishedReviewFilter() })
    .toArray();
  const ratings = new Map<string, { borrower: number[]; lender: number[] }>();
  for (const id of unique) ratings.set(id, { borrower: [], lender: [] });

  for (const exchange of exchanges) {
    const owner = empty.get(exchange.ownerId);
    if (owner) {
      owner.completedExchanges += 1;
      owner.completedLends += 1;
    }
    const borrower = empty.get(exchange.borrowerId);
    if (borrower) {
      borrower.completedExchanges += 1;
      borrower.completedBorrows += 1;
    }
  }

  for (const review of reviewDocs) {
    const exchange = exchangeById.get(review.exchangeId);
    const bucket = ratings.get(review.recipientId);
    if (!exchange || !bucket) continue;
    if (exchange.borrowerId === review.recipientId) bucket.borrower.push(review.rating);
    else if (exchange.ownerId === review.recipientId) bucket.lender.push(review.rating);
  }

  for (const id of unique) {
    const stats = empty.get(id)!;
    const bucket = ratings.get(id)!;
    stats.borrowerReviewCount = bucket.borrower.length;
    stats.lenderReviewCount = bucket.lender.length;
    stats.ratingAsBorrower = average(bucket.borrower);
    stats.ratingAsLender = average(bucket.lender);
  }

  const borrowing = exchanges.filter((exchange) => unique.includes(exchange.borrowerId));
  if (borrowing.length) {
    const [requests, disputes] = await Promise.all([
      collections.requests.find({ id: { $in: borrowing.map((exchange) => exchange.requestId) } }).toArray(),
      collections.disputes
        .find({
          exchangeId: { $in: borrowing.map((exchange) => exchange.id) },
          status: { $nin: ["rejected", "withdrawn"] },
        })
        .toArray(),
    ]);
    const requestById = new Map(requests.map((item) => [item.id, item]));
    const disputed = new Set(disputes.map((item) => item.exchangeId));
    for (const id of unique) {
      const history = borrowing.filter((exchange) => exchange.borrowerId === id && !disputed.has(exchange.id));
      if (history.length < TRUST_CONFIG.reliabilityMinimumCompletedBorrows) continue;
      const onTime = history.filter((exchange) => {
        const request = requestById.get(exchange.requestId);
        const returned = exchange.returnStartedAt ?? exchange.returnedAt;
        if (!request || !returned) return false;
        return returned.getTime() <= new Date(`${request.endDate}T23:59:59.999+05:30`).getTime();
      }).length;
      const ratio = onTime / history.length;
      const stats = empty.get(id)!;
      if (ratio >= 0.9) stats.reliabilityLabel = "Returns on time";
      else if (ratio >= 0.7) stats.reliabilityLabel = "Usually returns on time";
    }
  }

  return empty;
}

function memberSince(date: Date): string {
  return date.toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function projectUser(user: AuthUserDoc, profile: ProfileDoc, stats: TrustStats, fullName = false): PublicUser {
  return {
    id: user.id,
    name: fullName ? user.name : publicDisplayName(user.name),
    image: user.image ?? null,
    area: profile.area,
    city: profile.city,
    completedExchanges: stats.completedExchanges,
    completedLends: stats.completedLends,
    completedBorrows: stats.completedBorrows,
    ratingAsBorrower: stats.ratingAsBorrower,
    borrowerReviewCount: stats.borrowerReviewCount,
    ratingAsLender: stats.ratingAsLender,
    lenderReviewCount: stats.lenderReviewCount,
    reliabilityLabel: stats.reliabilityLabel,
    newToBorrowBox: stats.completedExchanges === 0,
    bio: profile.bio,
    memberSince: memberSince(user.createdAt),
    verification: { email: Boolean(user.emailVerified) },
  };
}

export async function projectPublicUsers(
  users: AuthUserDoc[],
  profiles: ProfileDoc[],
  fullNameIds: ReadonlySet<string> = new Set(),
): Promise<Record<string, PublicUser>> {
  const profileMap = new Map(profiles.map((profile) => [profile._id, profile]));
  const stats = await trustStatsFor(users.map((user) => user.id));
  return Object.fromEntries(
    users.flatMap((user) => {
      const profile = profileMap.get(user.id);
      const userStats = stats.get(user.id);
      return profile && userStats ? [[user.id, projectUser(user, profile, userStats, fullNameIds.has(user.id))]] : [];
    }),
  );
}

export async function loadPublicUsers(ids: string[], fullNameIds: ReadonlySet<string> = new Set()) {
  const unique = [...new Set(ids)].filter(Boolean);
  if (!unique.length) return {};
  const [users, profiles] = await Promise.all([
    collections.authUsers.find({ id: { $in: unique } }).toArray(),
    collections.profiles.find({ _id: { $in: unique } }).toArray(),
  ]);
  return projectPublicUsers(users, profiles, fullNameIds);
}

export async function loadPublicUser(id: string, fullName = false): Promise<PublicUser | null> {
  const users = await loadPublicUsers([id], fullName ? new Set([id]) : new Set());
  return users[id] ?? null;
}

export async function accountFor(user: AuthUserDoc, profile: ProfileDoc): Promise<Account> {
  const stats = (await trustStatsFor([user.id])).get(user.id)!;
  return { ...projectUser(user, profile, stats, true), email: user.email, phone: profile.phone };
}
