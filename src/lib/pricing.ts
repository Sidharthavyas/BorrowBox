export interface BorrowCost {
  days: number;
  rental: number;
  deposit: number;
  /** Rental plus refundable deposit, settled in person at handover. */
  total: number;
}

/** Daily price × days, plus the refundable deposit. Frontend estimate only — no payment is taken. */
export function calculateBorrowCost(pricePerDay: number, deposit: number, days: number): BorrowCost {
  const safeDays = Math.max(0, Math.floor(days));
  const rental = Math.max(0, pricePerDay) * safeDays;
  const safeDeposit = Math.max(0, deposit);
  return { days: safeDays, rental, deposit: safeDeposit, total: rental + safeDeposit };
}
