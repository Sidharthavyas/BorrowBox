/** Central Trust & Safety V1 policy knobs. Change policy here, not in routes. */
export const TRUST_CONFIG = Object.freeze({
  roleRatingMinimumReviews: 3,
  reliabilityMinimumCompletedBorrows: 5,
  reviewRevealAfterDays: 7,
  pinTtlMinutes: 10,
  pinMaxAttempts: 5,
  returnConfirmationHours: 48,
  disputeResponseDays: 7,
  risk: Object.freeze({
    mediumDailyPrice: 300,
    mediumDeposit: 2_000,
    highDailyPrice: 1_000,
    highDeposit: 10_000,
  }),
});

export const ACTIVE_DISPUTE_STATUSES = ["open", "awaiting_response", "under_review"] as const;
