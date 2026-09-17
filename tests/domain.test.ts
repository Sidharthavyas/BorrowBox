import assert from "node:assert/strict";
import test from "node:test";
import { daysBetween, parseISODate } from "../src/lib/dates.ts";
import { calculateBorrowCost } from "../src/lib/pricing.ts";

test("calendar day calculations are stable across month boundaries", () => {
  assert.equal(daysBetween("2026-09-30", "2026-10-02"), 2);
  assert.equal(daysBetween("2026-09-17", "2026-09-17"), 0);
  assert.equal(daysBetween("2026-09-18", "2026-09-17"), 0);
});

test("invalid date text is rejected", () => {
  assert.equal(parseISODate("17-09-2026"), null);
  assert.equal(parseISODate("2026-02-31"), null);
  assert.equal(parseISODate("not-a-date"), null);
});

test("borrow cost never produces negative rental or deposit values", () => {
  assert.deepEqual(calculateBorrowCost(100, 500, 3), { days: 3, rental: 300, deposit: 500, total: 800 });
  assert.deepEqual(calculateBorrowCost(-100, -500, -3), { days: 0, rental: 0, deposit: 0, total: 0 });
});
